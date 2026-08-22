import { asSnapshotValidationError, MarketDataIntegrityError } from "../errors.js";
import { AdapterRegistry } from "../adapters/index.js";
import { AuditTrail } from "../audit/trail.js";
import { PRICE_STALE_MS } from "../constants.js";
import { TtlCache } from "../data/cache.js";
import { assertSnapshotIntegrity } from "../data/integrity.js";
import { priceFreshness } from "../data/quality.js";
import { TokenBucketLimiter } from "../data/rate-limiter.js";
import { MemoryLogger, type Logger } from "../logging/logger.js";
import { analysisOptionsSchema, marketSnapshotSchema } from "../schemas/index.js";
import {
  ANALYSIS_DISCLAIMER,
  type AnalysisOptions,
  type AnalysisReport,
  type EngineScore,
  FactorKey,
  DataSufficiency,
  DEFAULT_TIMEFRAME_STACK,
  NoTradeReasonCode,
  Stance,
  TradeDecision,
  type WeightedScores,
} from "../types/index.js";
import type { MarketSnapshot } from "../types/market.js";
import { BehavioralEngine } from "./behavioral.js";
import { BreakoutEngine } from "./breakout.js";
import { ContradictionEngine } from "./contradiction.js";
import { EntryEngine, StrategyClassifier } from "./entry.js";
import { CatalystEngine, EventEngine, EventRiskEngine } from "./events.js";
import { ExplanationEngine } from "./explanation.js";
import { ExtremumEngine } from "./structure.js";
import { FundamentalEngine } from "./fundamental.js";
import { GeopoliticalEngine } from "./geopolitical.js";
import { IntermarketEngine } from "./intermarket.js";
import { LiquidityEngine } from "./liquidity.js";
import { CentralBankEngine, MacroEngine } from "./macro.js";
import { NoTradeEngine } from "./no-trade.js";
import { OrderFlowEngine } from "./order-flow.js";
import { DataCompletenessEngine } from "./completeness.js";
import { WaitConditionEngine } from "./wait.js";
import { MarketRegimeEngine } from "./regime.js";
import { RelativeValueEngine } from "./relative-value.js";
import { CostEngine, ExpectedValueEngine, RiskEngine, RiskRewardEngine } from "./risk.js";
import { ScenarioAnalysisEngine, TradeScenarioEngine } from "./scenario.js";
import { SentimentEngine } from "./sentiment.js";
import { DynamicWeightingEngine, SignalEngine } from "./signal.js";
import { MomentumEngine } from "./momentum.js";
import { SessionEngine } from "./session.js";
import { MultiTimeframeEngine } from "./timeframe.js";
import { VolatilityEngine } from "./volatility.js";
import { biasFromNet, emptyScore } from "./scoring.js";

export class UniversalAnalysisPipeline {
  constructor(
    private readonly adapters = new AdapterRegistry(),
    private readonly logger: Logger = new MemoryLogger(),
    private readonly cache = new TtlCache(),
    private readonly limiter = new TokenBucketLimiter(),
    private readonly fundamental = new FundamentalEngine(),
    private readonly macro = new MacroEngine(),
    private readonly centralBank = new CentralBankEngine(),
    private readonly geo = new GeopoliticalEngine(),
    private readonly relative = new RelativeValueEngine(),
    private readonly intermarket = new IntermarketEngine(),
    private readonly sentiment = new SentimentEngine(),
    private readonly mtf = new MultiTimeframeEngine(),
    private readonly extremes = new ExtremumEngine(),
    private readonly breakout = new BreakoutEngine(),
    private readonly vol = new VolatilityEngine(),
    private readonly momentum = new MomentumEngine(),
    private readonly session = new SessionEngine(),
    private readonly liquidity = new LiquidityEngine(),
    private readonly regime = new MarketRegimeEngine(),
    private readonly behavioral = new BehavioralEngine(),
    private readonly events = new EventEngine(),
    private readonly eventRisk = new EventRiskEngine(),
    private readonly catalysts = new CatalystEngine(),
    private readonly weighting = new DynamicWeightingEngine(),
    private readonly signals = new SignalEngine(),
    private readonly contradiction = new ContradictionEngine(),
    private readonly entry = new EntryEngine(),
    private readonly strategy = new StrategyClassifier(),
    private readonly rr = new RiskRewardEngine(),
    private readonly risk = new RiskEngine(),
    private readonly cost = new CostEngine(),
    private readonly ev = new ExpectedValueEngine(),
    private readonly noTrade = new NoTradeEngine(),
    private readonly scenarios = new TradeScenarioEngine(),
    private readonly narratives = new ScenarioAnalysisEngine(),
    private readonly explanation = new ExplanationEngine(),
    private readonly completeness = new DataCompletenessEngine(),
    private readonly orderFlow = new OrderFlowEngine(),
    private readonly wait = new WaitConditionEngine(),
  ) {}

  analyze(raw: MarketSnapshot, rawOptions: AnalysisOptions = {}): AnalysisReport {
    try {
      return this.run(marketSnapshotSchema.parse(raw) as MarketSnapshot, analysisOptionsSchema.parse(rawOptions));
    } catch (error) {
      const invalid = asSnapshotValidationError(error);
      if (invalid) {
        this.logger.error("snapshot validation failed", { issues: invalid.issues.length });
        throw invalid;
      }
      if (error instanceof MarketDataIntegrityError) {
        this.logger.error("market data integrity check failed", { message: error.message, ...error.detail });
      }
      throw error;
    }
  }

  private run(snapshot: MarketSnapshot, options: AnalysisOptions): AnalysisReport {
    const audit = new AuditTrail();
    const timeframes = options.timeframes ?? DEFAULT_TIMEFRAME_STACK;
    const asOf = options.asOf ?? snapshot.asOf;
    assertSnapshotIntegrity(snapshot, asOf, options.expectedInstrumentId);
    const session = this.session.classify(asOf, snapshot.instrument);
    audit.record("IDENTIFY_SESSION", { name: session.name, inSession: session.inSession ?? "unknown" });

    if (!this.limiter.allow(snapshot.instrument.id)) {
      this.logger.warn("rate limit hit", { instrument: snapshot.instrument.id });
    }

    audit.record("IDENTIFY_INSTRUMENT", { id: snapshot.instrument.id, symbol: snapshot.instrument.symbol });
    audit.record("IDENTIFY_ASSET_CLASS", { assetClass: snapshot.instrument.assetClass });

    const adapter = this.adapters.get(snapshot.instrument.assetClass);
    const profile = adapter.profile(snapshot.instrument);
    audit.record("LOAD_INSTRUMENT_PROFILE", {
      fundamentals: profile.relevantFundamentals,
      intermarket: profile.relevantIntermarket,
    });

    const quoteQuality = priceFreshness(snapshot.quote.source, asOf);
    const htf = timeframes.find((t) => t.role === "HIGHER");
    const htfCandles = htf ? snapshot.candles[htf.id] ?? [] : [];
    const missingCritical: string[] = [];
    for (const req of adapter.criticalData()) {
      if (req === "quote" && !(snapshot.quote.price > 0)) {
        missingCritical.push("quote");
      }
      if (req === "higher-timeframe candles" && htfCandles.length < 20) {
        missingCritical.push("higher-timeframe candles");
      }
      if (req === "costs" && snapshot.costs === undefined) {
        missingCritical.push("costs");
      }
    }
    const stale = quoteQuality.stale || asOf.getTime() - snapshot.quote.timestamp.getTime() > PRICE_STALE_MS;

    audit.record("COLLECT_FUNDAMENTAL_DATA", { n: snapshot.fundamentals.length });
    const fundamental = this.fundamental.evaluate(snapshot, adapter);
    const macroScore = this.macro.evaluate(snapshot, adapter);
    const cb = this.centralBank.evaluate(snapshot);
    const mergedMacro = mergeEngine("macro", [macroScore, cb]);
    audit.record("COLLECT_MACRO_DATA", { n: snapshot.macro.length, banks: snapshot.centralBank?.length ?? 0 });

    const intermarketScore = this.intermarket.evaluate(snapshot, adapter.relevantIntermarket());
    audit.record("COLLECT_INTERMARKET_DATA", { n: snapshot.intermarket.length });
    const sentimentScore = this.sentiment.evaluate(snapshot, adapter);
    audit.record("COLLECT_SENTIMENT", { n: snapshot.sentiment.length });
    const geoScore = this.geo.evaluate(snapshot, adapter);
    audit.record("COLLECT_GEOPOLITICAL_EVENTS", { n: snapshot.geopolitics.length });

    const eventRisk = this.eventRisk.evaluate(snapshot, asOf);
    audit.record("CHECK_EVENT_RISK", { risk: eventRisk.risk, blocking: eventRisk.blocking });
    this.events.map(snapshot);

    const mtf = this.mtf.analyze(snapshot, timeframes);
    const htfMs = htf?.milliseconds ?? 86_400_000;
    const volatility = this.vol.evaluate(htfCandles, htfMs, snapshot.impliedVolatility?.value);
    const completeness = this.completeness.audit(snapshot, adapter, htf?.id);
    const orderFlow = this.orderFlow.evaluate(snapshot);
    const breakout = this.breakout.classify(htfCandles, mtf.higher);
    const marketRegime = this.regime.classify({
      higher: mtf.higher,
      middle: mtf.middle,
      volatility,
      breakout,
      eventRisk: eventRisk.risk,
    });
    audit.record("IDENTIFY_MARKET_REGIME", { marketRegime });
    audit.record("ANALYZE_HIGHER_TIMEFRAME", { present: Boolean(mtf.higher) });
    audit.record("ANALYZE_MIDDLE_TIMEFRAME", { present: Boolean(mtf.middle) });
    audit.record("ANALYZE_LOWER_TIMEFRAME", { present: Boolean(mtf.lower) });

    const keyExtremes = htf ? this.extremes.detect(htf.id, htfCandles, asOf) : [];
    audit.record("IDENTIFY_EXTREMES", { n: keyExtremes.length });
    const liquidityScore = this.liquidity.evaluate(snapshot);
    audit.record("IDENTIFY_LIQUIDITY", { sufficiency: liquidityScore.sufficiency });
    audit.record("CLASSIFY_BREAKOUT", { classification: breakout.classification });
    const behavioral = this.behavioral.classify({
      regime: marketRegime,
      higher: mtf.higher,
      middle: mtf.middle,
      lower: mtf.lower,
      breakout,
      volatility,
    });
    audit.record("CLASSIFY_BEHAVIORAL_MODEL", { models: behavioral.map((b) => b.model) });

    const relative = this.relative.evaluate(snapshot, adapter);
    const structureScore = structureEngineScore(mtf.higher);
    const lowerTf = timeframes.find((t) => t.role === "LOWER");
    const momentumCandles = (lowerTf ? snapshot.candles[lowerTf.id] : undefined) ?? htfCandles;
    const momentumScore = this.momentum.evaluate(momentumCandles);
    const volScore = volEngineScore(volatility);

    const byFactor = {
      [FactorKey.FUNDAMENTAL]: fundamental,
      [FactorKey.MACRO]: mergedMacro,
      [FactorKey.RELATIVE_STRENGTH]: relative.score,
      [FactorKey.INTERMARKET]: intermarketScore,
      [FactorKey.GEOPOLITICAL]: geoScore,
      [FactorKey.SENTIMENT]: sentimentScore,
      [FactorKey.REGIME]: regimeScore(marketRegime),
      [FactorKey.STRUCTURE]: structureScore,
      [FactorKey.MOMENTUM]: momentumScore,
      [FactorKey.LIQUIDITY]: liquidityScore,
      [FactorKey.VOLATILITY]: volScore,
      [FactorKey.EVENT_RISK]: eventRisk.score,
    };

    const weights = this.weighting.weights(adapter, {
      assetClass: snapshot.instrument.assetClass,
      regime: marketRegime,
      tradingStyle: options.tradingStyle,
      session: snapshot.instrument.session,
      eventRisk: eventRisk.risk,
    });
    let combined: WeightedScores = this.signals.combine(byFactor, weights);
    audit.record("CALCULATE_BULL_BEAR_SCORE", { bull: combined.bull, bear: combined.bear, net: combined.net });

    const conflicts = this.contradiction.inspect(combined);
    combined = { ...combined, confidence: conflicts.confidence };
    if (conflicts.critical) {
      combined = { ...combined, stance: Stance.NO_TRADE };
    }
    audit.record("CHECK_CONTRADICTIONS", { n: conflicts.contradictions.length, critical: conflicts.critical });

    const style = this.strategy.classify({ style: options.tradingStyle, volatility, snapshot });
    const tentativeDecision =
      combined.stance === Stance.SHORT || combined.stance === Stance.STRONG_SHORT
        ? TradeDecision.SHORT
        : combined.stance === Stance.LONG || combined.stance === Stance.STRONG_LONG
          ? TradeDecision.LONG
          : TradeDecision.NO_TRADE;
    const levels = this.rr.levels({
      price: snapshot.quote.price,
      direction: tentativeDecision,
      higher: mtf.higher,
      volatility,
    });
    const historicalEv = this.ev.value(snapshot.historicalStats);
    const costs = this.cost.evaluate({ snapshot, levels, volatility, historicalEvR: historicalEv });
    const riskPlan = this.risk.plan({
      instrument: snapshot.instrument,
      account: snapshot.account,
      levels,
      costs: snapshot.costs,
      stats: snapshot.historicalStats,
    });
    const entry = this.entry.checklist({
      stance: combined.stance,
      regime: marketRegime,
      higher: mtf.higher,
      middle: mtf.middle,
      lower: mtf.lower,
      breakout,
      behavioral,
      riskReward: levels?.riskReward,
      eventBlocking: eventRisk.blocking,
    });

    const sufficiency =
      missingCritical.length > 0
        ? DataSufficiency.INSUFFICIENT
        : [fundamental, mergedMacro, structureScore].every((s) => s.sufficiency === DataSufficiency.INSUFFICIENT)
          ? DataSufficiency.INSUFFICIENT
          : DataSufficiency.PARTIAL;

    const directionalStance =
      combined.stance === Stance.LONG ||
      combined.stance === Stance.STRONG_LONG ||
      combined.stance === Stance.SHORT ||
      combined.stance === Stance.STRONG_SHORT;
    const noTradeReasons = this.noTrade.reasons({
      sufficiency,
      stale,
      regime: marketRegime,
      liquidityScore: this.liquidity.scoreValue(snapshot),
      volatilityBucket: volatility.bucket,
      eventBlocking: eventRisk.blocking,
      contradictions: conflicts.contradictions,
      entry,
      costs,
      dataMissing: missingCritical,
      directionalStance,
    });
    if (options.halt) {
      noTradeReasons.push({
        code: NoTradeReasonCode.EXECUTION_RISK,
        detail: options.haltReason ?? "caller-imposed halt — the engine does not lift a halt on its own",
      });
    }

    let decision = this.entry.decision(entry, combined.stance);
    if (noTradeReasons.length > 0) {
      decision = TradeDecision.NO_TRADE;
    }
    if (sufficiency === DataSufficiency.INSUFFICIENT) {
      decision = TradeDecision.NO_TRADE;
    }
    const actionableLevels = decision === TradeDecision.NO_TRADE ? undefined : levels;

    const dominant = dominantFactors(combined);
    const conflicting = conflicts.contradictions.map((c) => `${c.left} vs ${c.right}`);
    const upcoming = this.catalysts.calendar(snapshot.events, asOf);
    const catalystNames = [...upcoming.TODAY, ...upcoming.NEXT_24H].map((e) => e.name);

    const summary = buildSummary(snapshot, decision, combined, marketRegime);
    const primary = this.scenarios.primary({
      symbol: snapshot.instrument.symbol,
      decision,
      levels: actionableLevels,
      confidence: combined.confidence,
      dominant,
      conflicting,
      catalysts: catalystNames,
      risks: noTradeReasons.map((r) => r.detail),
      summary,
    });
    const alternative = this.scenarios.alternative(primary);
    audit.record("GENERATE_SCENARIOS", { decision });
    audit.record("CALCULATE_RISK", { positionSize: riskPlan.positionSize });
    audit.record("CALCULATE_COSTS", { veto: costs.veto });
    audit.record("CHECK_EXPECTED_VALUE", { ev: historicalEv });
    audit.record("RETURN", { decision });

    const facts = [
      `price ${snapshot.quote.price} asOf ${asOf.toISOString()}`,
      `session ${session.name}${session.inSession === undefined ? " (hours not supplied)" : session.inSession ? " in-session" : " outside session"}`,
      `regime ${marketRegime}`,
      `fundamental net ${fundamental.net.toFixed(1)}`,
      `macro net ${mergedMacro.net.toFixed(1)}`,
      `structure ${mtf.higher?.trendAligned ?? "n/a"}`,
      `breakout ${breakout.classification}`,
    ];

    const waitConditions = this.wait.conditions({
      decision,
      stance: combined.stance,
      entry,
      reasons: noTradeReasons,
      orderFlow,
      completeness,
    });
    const liquidityLevels = this.liquidity.keyPrices(snapshot);
    const report: AnalysisReport = {
      instrument: snapshot.instrument,
      profile,
      assetClass: snapshot.instrument.assetClass,
      currentPrice: snapshot.quote.price,
      asOf,
      dataMode: snapshot.dataMode,
      dataSource: snapshot.quote.source.source,
      sufficiency,
      marketRegime,
      fundamentalBias: biasFromNet(fundamental.net),
      technicalBias: biasFromNet(structureScore.net),
      intermarketBias: biasFromNet(intermarketScore.net),
      sentiment: biasFromNet(sentimentScore.net),
      geopoliticalRisk: Math.abs(geoScore.net),
      eventRisk: eventRisk.risk,
      volatility,
      liquidityScore: this.liquidity.scoreValue(snapshot),
      liquidityLevels,
      multiTimeframe: mtf.byTf,
      keyExtremes,
      keyLevels: [...liquidityLevels, ...(mtf.higher?.support ?? []), ...(mtf.higher?.resistance ?? [])],
      breakout,
      behavioral,
      primaryScenario: primary,
      alternativeScenario: alternative,
      invalidation: actionableLevels?.invalidation,
      entryZone: actionableLevels?.entryZone,
      stop: actionableLevels?.stop,
      targets: actionableLevels?.targets ?? [],
      riskReward: actionableLevels?.riskReward,
      confidence: combined.confidence,
      dominantFactors: dominant,
      conflictingFactors: conflicting,
      noTradeConditions: noTradeReasons,
      upcomingCatalysts: [...new Set([...upcoming.TODAY, ...upcoming.NEXT_7_DAYS].map((e) => `${e.name} @ ${e.timestamp.toISOString()}`))],
      decision,
      stance: combined.stance,
      scores: combined,
      narratives: this.narratives.narratives({ scores: combined, contradictions: conflicts.contradictions, decision }),
      explanation: this.explanation.explain({
        snapshot,
        scores: combined,
        decision,
        contradictions: conflicts.contradictions,
        summaryFacts: facts,
        higher: mtf.higher,
        breakout,
      }),
      entry,
      costs,
      risk: riskPlan,
      strategyStyle: style,
      dataQuality: [quoteQuality],
      timeframes,
      relativeValue: relative.kind,
      session,
      completeness,
      waitConditions,
      orderFlow,
      auditId: audit.trailId,
      disclaimer: ANALYSIS_DISCLAIMER,
    };

    this.cache.set(`last:${snapshot.instrument.id}`, report);
    this.logger.info("analysis complete", {
      symbol: snapshot.instrument.symbol,
      decision,
      sufficiency,
      auditId: audit.trailId,
    });
    return report;
  }
}

function mergeEngine(name: string, scores: EngineScore[]): EngineScore {
  const assessments = scores.flatMap((s) => s.assessments);
  const missing = scores.flatMap((s) => s.missing);
  const bull = scores.reduce((s, x) => s + x.bull, 0) / scores.length;
  const bear = scores.reduce((s, x) => s + x.bear, 0) / scores.length;
  const confidence = scores.reduce((s, x) => s + x.confidence, 0) / scores.length;
  const sufficiency = scores.some((s) => s.sufficiency === DataSufficiency.SUFFICIENT)
    ? scores.every((s) => s.sufficiency === DataSufficiency.SUFFICIENT)
      ? DataSufficiency.SUFFICIENT
      : DataSufficiency.PARTIAL
    : scores.every((s) => s.sufficiency === DataSufficiency.INSUFFICIENT)
      ? DataSufficiency.INSUFFICIENT
      : DataSufficiency.PARTIAL;
  return {
    engine: name,
    bull,
    bear,
    neutral: 100 - Math.max(bull, bear),
    net: bull - bear,
    confidence,
    assessments,
    missing,
    sufficiency,
  };
}

function structureEngineScore(structure: ReturnType<MultiTimeframeEngine["analyze"]>["higher"]): EngineScore {
  if (!structure) {
    return emptyScore("structure", ["higher-timeframe structure"]);
  }
  const signed = structure.trendAligned === "POSITIVE" ? 0.6 : structure.trendAligned === "NEGATIVE" ? -0.6 : 0;
  return {
    engine: "structure",
    bull: signed > 0 ? 60 : 0,
    bear: signed < 0 ? 60 : 0,
    neutral: signed === 0 ? 80 : 20,
    net: signed * 100,
    confidence: 55,
    assessments: [],
    missing: [],
    sufficiency: DataSufficiency.SUFFICIENT,
  };
}

function volEngineScore(vol: AnalysisReport["volatility"]): EngineScore {
  const extreme = vol.bucket === "EXTREME" || vol.bucket === "HIGH";
  return {
    engine: "volatility",
    bull: 0,
    bear: 0,
    neutral: extreme ? 40 : 80,
    net: 0,
    confidence: vol.atr === undefined ? 20 : 60,
    assessments: [],
    missing: vol.missing,
    sufficiency: vol.atr === undefined ? DataSufficiency.PARTIAL : DataSufficiency.SUFFICIENT,
  };
}

function regimeScore(regime: AnalysisReport["marketRegime"]): EngineScore {
  const bull = regime === "TREND_UP" || regime === "BREAKOUT" || regime === "ACCUMULATION" ? 55 : 0;
  const bear = regime === "TREND_DOWN" || regime === "BREAKDOWN" || regime === "DISTRIBUTION" ? 55 : 0;
  return {
    engine: "regime",
    bull,
    bear,
    neutral: bull === 0 && bear === 0 ? 70 : 25,
    net: bull - bear,
    confidence: regime === "UNCERTAIN" ? 20 : 60,
    assessments: [],
    missing: [],
    sufficiency: DataSufficiency.SUFFICIENT,
  };
}

function dominantFactors(scores: WeightedScores): string[] {
  return Object.entries(scores.byFactor)
    .map(([k, v]) => ({ k, mag: Math.abs(v.net) * (scores.weights[k as FactorKey] ?? 0) }))
    .sort((a, b) => b.mag - a.mag)
    .slice(0, 5)
    .map((x) => x.k);
}

function buildSummary(
  snapshot: MarketSnapshot,
  decision: TradeDecision,
  scores: WeightedScores,
  regime: AnalysisReport["marketRegime"],
): string {
  return [
    `${snapshot.instrument.symbol} regime=${regime}.`,
    `Net score ${scores.net.toFixed(1)} / confidence ${scores.confidence.toFixed(1)} (agreement quality, not P(profit)).`,
    `Decision ${decision}. Data may support a scenario; they do not assert that price will move that way.`,
    `Invalidation is the structural stop if a scenario is proposed.`,
  ].join(" ");
}
