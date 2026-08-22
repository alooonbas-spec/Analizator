import { describe, expect, it } from "vitest";
import { CentralBankEngine, MarketStructureEngine, AdaptiveLearningEngine, ExpectedValueEngine, FactorKey, ModelValidationEngine, NoTradeEngine, PerformanceEngine, RiskRewardEngine, MomentumEngine, SignalEngine, DataSufficiency } from "../src/index.js";
import type { ClosedTrade } from "../src/index.js";
import { candleSchema } from "../src/schemas/index.js";
import { generateCandles, bankSource, AS_OF, bondSnapshot, exchangeSource } from "./fixtures.js";
import { MIN_VALIDATION_SAMPLE, MIN_WEIGHT_UPDATE_SAMPLE } from "../src/constants.js";

describe("CentralBankEngine", () => {
  it("uses expected future policy versus current policy, not the spot rate alone", () => {
    const snapshot = bondSnapshot();
    snapshot.centralBank = [
      {
        institution: "Fed",
        policyRate: 5.25,
        expectedFutureRate: 4.0,
        source: bankSource(),
      },
    ];
    const easing = new CentralBankEngine().evaluate(snapshot);
    expect(easing.net).toBeLessThan(0);
    expect(easing.assessments[0]?.notes.join(" ")).toMatch(/expectedFuturePolicy/);
    expect(easing.assessments[0]?.notes.join(" ")).toMatch(/not treated as a sufficient signal/);
  });
});

describe("MarketStructureEngine", () => {
  it("labels an uptrend as higher highs / higher lows rather than a buy signal", () => {
    const candles = generateCandles({
      timeframe: "H1",
      start: 100,
      bars: 60,
      intervalMs: 3_600_000,
      endTime: AS_OF,
      drift: 0.01,
      noise: 0.0005,
      seed: 7,
    });
    const snap = new MarketStructureEngine().analyze("H1", candles);
    expect(snap).toBeDefined();
    expect(snap?.labels).toContain("HIGHER_HIGH");
    expect(snap?.trendAligned).toBe("POSITIVE");
  });
});

describe("AdaptiveLearningEngine", () => {
  it("refuses to change weights after a handful of trades", () => {
    const weights = {
      [FactorKey.FUNDAMENTAL]: 0.2,
      [FactorKey.MACRO]: 0.2,
      [FactorKey.RELATIVE_STRENGTH]: 0.1,
      [FactorKey.INTERMARKET]: 0.1,
      [FactorKey.GEOPOLITICAL]: 0.05,
      [FactorKey.SENTIMENT]: 0.05,
      [FactorKey.REGIME]: 0.05,
      [FactorKey.STRUCTURE]: 0.1,
      [FactorKey.MOMENTUM]: 0.05,
      [FactorKey.LIQUIDITY]: 0.05,
      [FactorKey.VOLATILITY]: 0.025,
      [FactorKey.EVENT_RISK]: 0.025,
    };
    const result = new AdaptiveLearningEngine().propose({
      closedTrades: [
        {
          id: "1",
          instrument: "EURUSD",
          assetClass: "FOREX",
          timeframe: "H1",
          strategy: "SWING",
          regime: "TREND_UP",
          confidence: 60,
          direction: "LONG",
          entry: 1.1,
          stop: 1.09,
          exit: 1.08,
          pnl: -100,
          r: -1,
          mae: 1,
          mfe: 0.2,
          durationMs: 1000,
          slippage: 0,
          commission: 0,
          reasonForEntry: "test",
          reasonForExit: "stop",
          ruleViolations: [],
          openedAt: AS_OF,
          closedAt: AS_OF,
        },
      ],
      current: weights,
    });
    expect(result.updated).toBe(false);
    expect(result.reason).toMatch(String(MIN_WEIGHT_UPDATE_SAMPLE));
  });
});

describe("schemas", () => {
  it("rejects inverted candles", () => {
    const parsed = candleSchema.safeParse({
      timeframe: "M1",
      openTime: AS_OF,
      closeTime: AS_OF,
      open: 1,
      high: 0.5,
      low: 1.5,
      close: 1,
      source: exchangeSource(),
    });
    expect(parsed.success).toBe(false);
  });
});

describe("RiskRewardEngine", () => {
  it("places a long stop below entry even if a stale swing sits above price", () => {
    const levels = new RiskRewardEngine().levels({
      price: 100,
      direction: "LONG",
      higher: {
        timeframe: "D1",
        swings: [],
        labels: [],
        support: [],
        resistance: [],
        trendAligned: "POSITIVE",
        lastSwingLow: {
          kind: "LOW",
          price: 120,
          time: AS_OF,
          timeframe: "D1",
          index: 10,
          strength: 2,
        },
      },
      volatility: { bucket: "NORMAL", atr: 2, missing: [] },
    });
    expect(levels?.stop).toBeDefined();
    expect(levels!.stop!).toBeLessThan(100);
  });
});

function closedTrades(n: number): ClosedTrade[] {
  return Array.from({ length: n }, (_, i) => ({
    id: String(i),
    instrument: "EURUSD",
    assetClass: "FOREX",
    timeframe: "H1",
    strategy: "SWING",
    regime: "TREND_UP",
    confidence: 60,
    direction: "LONG",
    entry: 1.1,
    stop: 1.09,
    exit: 1.11,
    pnl: 100,
    r: 1,
    mae: 0.2,
    mfe: 1,
    durationMs: 1000,
    slippage: 0,
    commission: 0,
    reasonForEntry: "test",
    reasonForExit: "target",
    ruleViolations: [],
    openedAt: AS_OF,
    closedAt: AS_OF,
  }));
}

function tradeWithR(r: number, closedAt = AS_OF): ClosedTrade {
  return {
    id: `r-${r}-${closedAt.getTime()}`,
    instrument: "EURUSD",
    assetClass: "FOREX",
    timeframe: "H1",
    strategy: "SWING",
    regime: "TREND_UP",
    confidence: 60,
    direction: "LONG",
    entry: 1.1,
    stop: 1.09,
    exit: 1.1 + r * 0.01,
    pnl: r * 100,
    r,
    mae: 0.2,
    mfe: Math.max(r, 0.2),
    durationMs: 1000,
    slippage: 0,
    commission: 0,
    reasonForEntry: "test",
    reasonForExit: r > 0 ? "target" : "stop",
    ruleViolations: [],
    openedAt: AS_OF,
    closedAt,
  };
}

describe("PerformanceEngine", () => {
  it("averages the two middle values for an even-sized R sample", () => {
    const slice = new PerformanceEngine().summarize([tradeWithR(-1), tradeWithR(1), tradeWithR(2), tradeWithR(4)]);
    expect(slice.medianR).toBeCloseTo(1.5, 10);
  });

  it("returns the middle value for an odd-sized R sample", () => {
    const slice = new PerformanceEngine().summarize([tradeWithR(-1), tradeWithR(3), tradeWithR(9)]);
    expect(slice.medianR).toBe(3);
  });

  it("computes win rate, expectancy, and profit factor from closed R", () => {
    const slice = new PerformanceEngine().summarize([tradeWithR(2), tradeWithR(-1), tradeWithR(-1)]);
    expect(slice.winRate).toBeCloseTo(1 / 3, 10);
    expect(slice.expectancy).toBeCloseTo(0, 10);
    expect(slice.profitFactor).toBeCloseTo(1, 10);
  });

  it("tracks max drawdown from a prior peak along the closed-trade equity curve, ordered by close time", () => {
    const day = (n: number) => new Date(AS_OF.getTime() + n * 86_400_000);
    const slice = new PerformanceEngine().summarize([
      tradeWithR(-1, day(2)),
      tradeWithR(3, day(0)),
      tradeWithR(-1, day(1)),
    ]);
    expect(slice.maxDrawdown).toBeCloseTo(-2, 10);
  });
});

describe("ModelValidationEngine", () => {
  it("passes a strategy with a sufficient out-of-sample size, no bias flags, and no fragile drawdown", () => {
    const report = new ModelValidationEngine().validate({
      inSample: closedTrades(200),
      outOfSample: closedTrades(MIN_VALIDATION_SAMPLE),
    });
    expect(report.passed).toBe(true);
  });

  it("does not pass a strategy flagged with a regime-fragile drawdown even with a sufficient sample", () => {
    const report = new ModelValidationEngine().validate({
      inSample: closedTrades(200),
      outOfSample: closedTrades(MIN_VALIDATION_SAMPLE),
      maxDrawdownR: -9,
    });
    expect(report.passed).toBe(false);
    expect(report.reasons.some((r) => r.includes("regime-fragile"))).toBe(true);
  });

  it("does not pass a strategy with look-ahead bias flagged", () => {
    const report = new ModelValidationEngine().validate({
      inSample: closedTrades(200),
      outOfSample: closedTrades(MIN_VALIDATION_SAMPLE),
      flags: { lookAheadBias: true },
    });
    expect(report.passed).toBe(false);
  });

  it("does not pass an undersized out-of-sample set", () => {
    const report = new ModelValidationEngine().validate({
      inSample: closedTrades(200),
      outOfSample: closedTrades(MIN_VALIDATION_SAMPLE - 1),
    });
    expect(report.passed).toBe(false);
  });
});

describe("NoTradeEngine", () => {
  const baseInput = {
    stale: false,
    regime: "TREND_UP" as const,
    liquidityScore: 80,
    volatilityBucket: "NORMAL" as const,
    eventBlocking: false,
    contradictions: [],
    entry: { context: true, structure: true, setup: true, trigger: true, risk: true, notes: [] },
    costs: { totalAbsolute: 0, components: {}, veto: false },
    dataMissing: [] as string[],
    directionalStance: true,
  };

  it("flags DATA INSUFFICIENT only when sufficiency is actually INSUFFICIENT", () => {
    const insufficient = new NoTradeEngine().reasons({
      ...baseInput,
      sufficiency: DataSufficiency.INSUFFICIENT,
      dataMissing: ["higher-timeframe candles"],
    });
    expect(insufficient.some((r) => r.detail.includes("DATA INSUFFICIENT"))).toBe(true);
  });

  it("does not flag DATA INSUFFICIENT for a PARTIAL read even if optional fields are missing", () => {
    const partial = new NoTradeEngine().reasons({
      ...baseInput,
      sufficiency: DataSufficiency.PARTIAL,
      dataMissing: ["orderFlow"],
    });
    expect(partial.some((r) => r.detail.includes("DATA INSUFFICIENT"))).toBe(false);
  });

  it("returns no reasons when every gate passes", () => {
    const clean = new NoTradeEngine().reasons({ ...baseInput, sufficiency: DataSufficiency.SUFFICIENT });
    expect(clean).toHaveLength(0);
  });
});

describe("ExpectedValueEngine", () => {
  it("subtracts supplied costs from a below-floor sample, not just from a validated one", () => {
    const belowFloor = new ExpectedValueEngine().value({ sampleSize: 10, expectancyR: 0.5 }, 0.2);
    expect(belowFloor).toBeCloseTo(0.3, 10);
  });

  it("returns the raw expectancy for a below-floor sample when no cost is supplied", () => {
    const belowFloor = new ExpectedValueEngine().value({ sampleSize: 10, expectancyR: 0.5 });
    expect(belowFloor).toBe(0.5);
  });

  it("returns undefined rather than inventing an expectancy when none is supplied", () => {
    expect(new ExpectedValueEngine().value(undefined)).toBeUndefined();
    expect(new ExpectedValueEngine().value({ sampleSize: 10 })).toBeUndefined();
  });

  it("derives expectancy from win rate and average R once the sample clears the floor", () => {
    const derived = new ExpectedValueEngine().value(
      { sampleSize: 40, winRate: 0.5, averageWinR: 2, averageLossR: -1 },
      0.1,
    );
    expect(derived).toBeCloseTo(0.5 * 2 - 0.5 * 1 - 0.1, 10);
  });
});

describe("MomentumEngine", () => {
  it("scores an advancing series as constructive without calling it a buy signal", () => {
    const candles = generateCandles({
      timeframe: "H1",
      start: 100,
      bars: 40,
      intervalMs: 3_600_000,
      endTime: AS_OF,
      drift: 0.008,
      noise: 0.0004,
      seed: 3,
    });
    const score = new MomentumEngine().evaluate(candles);
    expect(score.net).toBeGreaterThan(0);
    expect(score.assessments[0]?.notes.join(" ")).toMatch(/not a forecast/);
  });
});

function score(engine: string, bull: number, bear: number, sufficiency: DataSufficiency) {
  return {
    engine,
    bull,
    bear,
    neutral: 100 - Math.max(bull, bear),
    net: bull - bear,
    confidence: 70,
    assessments: [],
    missing: sufficiency === DataSufficiency.INSUFFICIENT ? ["x"] : [],
    sufficiency,
  };
}

describe("SignalEngine", () => {
  it("does not let missing or non-directional engines dilute a bullish stack toward zero", () => {
    const weights = {
      [FactorKey.FUNDAMENTAL]: 0.4,
      [FactorKey.MACRO]: 0.1,
      [FactorKey.RELATIVE_STRENGTH]: 0.05,
      [FactorKey.INTERMARKET]: 0.05,
      [FactorKey.GEOPOLITICAL]: 0.05,
      [FactorKey.SENTIMENT]: 0.05,
      [FactorKey.REGIME]: 0.05,
      [FactorKey.STRUCTURE]: 0.15,
      [FactorKey.MOMENTUM]: 0.05,
      [FactorKey.LIQUIDITY]: 0.02,
      [FactorKey.VOLATILITY]: 0.02,
      [FactorKey.EVENT_RISK]: 0.01,
    };
    const combined = new SignalEngine().combine(
      {
        [FactorKey.FUNDAMENTAL]: score("fundamental", 80, 0, DataSufficiency.SUFFICIENT),
        [FactorKey.MACRO]: score("macro", 0, 0, DataSufficiency.INSUFFICIENT),
        [FactorKey.RELATIVE_STRENGTH]: score("rs", 0, 0, DataSufficiency.INSUFFICIENT),
        [FactorKey.INTERMARKET]: score("im", 0, 0, DataSufficiency.INSUFFICIENT),
        [FactorKey.GEOPOLITICAL]: score("geo", 0, 0, DataSufficiency.SUFFICIENT),
        [FactorKey.SENTIMENT]: score("sent", 0, 0, DataSufficiency.INSUFFICIENT),
        [FactorKey.REGIME]: score("regime", 55, 0, DataSufficiency.SUFFICIENT),
        [FactorKey.STRUCTURE]: score("structure", 60, 0, DataSufficiency.SUFFICIENT),
        [FactorKey.MOMENTUM]: score("mom", 50, 0, DataSufficiency.SUFFICIENT),
        [FactorKey.LIQUIDITY]: score("liq", 0, 0, DataSufficiency.PARTIAL),
        [FactorKey.VOLATILITY]: score("vol", 0, 0, DataSufficiency.SUFFICIENT),
        [FactorKey.EVENT_RISK]: score("event", 0, 0, DataSufficiency.SUFFICIENT),
      },
      weights,
    );
    expect(combined.net).toBeGreaterThan(40);
    expect(combined.stance).toBe("LONG");
  });
});
