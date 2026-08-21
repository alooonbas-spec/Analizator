import { describe, expect, it } from "vitest";
import { UniversalAnalysisPipeline, DataSufficiency, TradeDecision, marketSnapshotSchema, InMemoryTradeJournal } from "../src/index.js";
import {
  forexSnapshot,
  cryptoSnapshot,
  commoditySnapshot,
  equitySnapshot,
  bondSnapshot,
  indexSnapshot,
  etfSnapshot,
  eurusdSnapshot,
  ethusdSnapshot,
  AS_OF,
} from "./fixtures.js";

describe("UniversalAnalysisPipeline across asset classes", () => {
  const engine = new UniversalAnalysisPipeline();

  it("uses one decision pipeline for FOREX, CRYPTO, COMMODITY, EQUITY, BOND, INDEX, and ETF", () => {
    const reports = [
      engine.analyze(forexSnapshot(), { asOf: AS_OF }),
      engine.analyze(cryptoSnapshot(), { asOf: AS_OF }),
      engine.analyze(commoditySnapshot(), { asOf: AS_OF }),
      engine.analyze(equitySnapshot(), { asOf: AS_OF }),
      engine.analyze(bondSnapshot(), { asOf: AS_OF }),
      engine.analyze(indexSnapshot(), { asOf: AS_OF }),
      engine.analyze(etfSnapshot(), { asOf: AS_OF }),
    ];

    expect(new Set(reports.map((r) => r.assetClass)).size).toBe(7);
    for (const report of reports) {
      expect(["LONG", "SHORT", "NO_TRADE"]).toContain(report.decision);
      expect(report.explanation.length).toBeGreaterThan(0);
      expect(report.explanation[0]?.technicalConfirmation).toBeTruthy();
      expect(report.explanation[0]?.tradeScenario).toBeTruthy();
      expect(report.disclaimer).toMatch(/Decision-support/);
      expect(report.scores.weights).toBeDefined();
      expect(report.profile.relevantFundamentals.length).toBeGreaterThan(3);
      expect(report.primaryScenario.reasoningSummary).not.toMatch(/guaranteed/i);
    }

    const [fx, crypto, metal, equity, bond, index, etf] = reports;
    expect(fx?.profile.relevantFundamentals).toContain("interest rates");
    expect(crypto?.profile.relevantFundamentals).toContain("funding");
    expect(metal?.profile.relevantFundamentals).toContain("inventories");
    expect(equity?.profile.relevantFundamentals).toContain("earnings");
    expect(bond?.profile.relevantFundamentals).toContain("yield curve");
    expect(index?.profile.relevantFundamentals).toContain("constituents");
    expect(etf?.profile.relevantFundamentals).toContain("premium/discount");

    expect(fx?.scores.weights.macro).not.toBeCloseTo(crypto?.scores.weights.macro ?? -1, 6);
    expect(equity?.scores.weights.fundamental).toBeGreaterThan(crypto?.scores.weights.fundamental ?? 1);
    expect(crypto?.scores.weights.liquidity).toBeGreaterThan(fx?.scores.weights.liquidity ?? 1);
    expect(bond?.scores.weights.macro).toBeGreaterThan(etf?.scores.weights.geopolitical ?? 1);
  });

  it("returns DATA INSUFFICIENT / NO_TRADE when higher-timeframe candles are missing", () => {
    const snap = forexSnapshot();
    snap.candles = {};
    const report = engine.analyze(snap, { asOf: AS_OF });
    expect(report.sufficiency).toBe(DataSufficiency.INSUFFICIENT);
    expect(report.decision).toBe(TradeDecision.NO_TRADE);
    expect(report.noTradeConditions.some((r) => r.detail.includes("DATA INSUFFICIENT"))).toBe(true);
  });

  it("refuses to trade when a high-impact event is too close", () => {
    const snap = equitySnapshot();
    snap.events = [
      {
        name: "earnings",
        category: "corporate",
        timestamp: new Date(AS_OF.getTime() + 10 * 60 * 1000),
        importance: 95,
        source: snap.quote.source,
      },
    ];
    const report = engine.analyze(snap, { asOf: AS_OF });
    expect(report.decision).toBe(TradeDecision.NO_TRADE);
    expect(report.noTradeConditions.some((r) => r.code === "event_risk")).toBe(true);
  });

  it("vetoes when spread consumes ATR", () => {
    const snap = forexSnapshot();
    snap.instrument = { ...snap.instrument, spread: 50 };
    snap.costs.spread = 50;
    const report = engine.analyze(snap, { asOf: AS_OF });
    expect(report.decision).toBe(TradeDecision.NO_TRADE);
    expect(report.costs.veto).toBe(true);
  });

  it("can emit a LONG setup when context, structure, setup, trigger, and risk agree", () => {
    const report = engine.analyze(forexSnapshot(), { asOf: AS_OF });
    expect(report.stance === "LONG" || report.stance === "STRONG_LONG").toBe(true);
    expect(report.decision).toBe(TradeDecision.LONG);
    expect(report.stop).toBeDefined();
    expect(report.stop!).toBeLessThan(report.currentPrice);
    expect(report.noTradeConditions).toEqual([]);
    expect(report.session.name).toBe("London");
    expect(report.session.inSession).toBe(true);
  });

  it("runs EURUSD and ETHUSD through the same pipeline as GBPNZD and BTCUSD", () => {
    const euro = engine.analyze(eurusdSnapshot(), { asOf: AS_OF });
    const ether = engine.analyze(ethusdSnapshot(), { asOf: AS_OF });
    expect(euro.assetClass).toBe("FOREX");
    expect(ether.assetClass).toBe("CRYPTO");
    expect(euro.profile.relevantFundamentals).toContain("interest rates");
    expect(ether.profile.relevantFundamentals).toContain("funding");
    expect(euro.scores.weights.macro).toBeGreaterThan(ether.scores.weights.macro);
  });

  it("round-trips a snapshot through JSON without inventing fields", () => {
    const original = forexSnapshot();
    const revived = marketSnapshotSchema.parse(JSON.parse(JSON.stringify(original)));
    const report = engine.analyze(revived, { asOf: AS_OF });
    expect(report.instrument.symbol).toBe("GBPNZD");
    expect(["LONG", "SHORT", "NO_TRADE"]).toContain(report.decision);
  });

  it("records a closed trade in the journal for later performance slices", () => {
    const report = engine.analyze(forexSnapshot(), { asOf: AS_OF });
    const journal = new InMemoryTradeJournal();
    journal.record({
      id: "t1",
      instrument: report.instrument.symbol,
      assetClass: report.assetClass,
      timeframe: "H1",
      strategy: report.strategyStyle,
      regime: report.marketRegime,
      confidence: report.confidence,
      direction: "LONG",
      entry: report.currentPrice,
      stop: report.currentPrice * 0.99,
      exit: report.currentPrice * 1.01,
      pnl: 100,
      r: 1,
      mae: 0.2,
      mfe: 1.2,
      durationMs: 3_600_000,
      slippage: 0,
      commission: 0,
      reasonForEntry: report.primaryScenario.reasoningSummary,
      reasonForExit: "target",
      ruleViolations: [],
      openedAt: AS_OF,
      closedAt: new Date(AS_OF.getTime() + 3_600_000),
    });
    expect(journal.summary().sampleSize).toBe(1);
    expect(journal.summary().winRate).toBe(1);
  });
});
