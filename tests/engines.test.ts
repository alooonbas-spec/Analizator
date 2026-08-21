import { describe, expect, it } from "vitest";
import { CentralBankEngine, MarketStructureEngine, AdaptiveLearningEngine, FactorKey, RiskRewardEngine, MomentumEngine } from "../src/index.js";
import { candleSchema } from "../src/schemas/index.js";
import { generateCandles, bankSource, AS_OF, bondSnapshot, exchangeSource } from "./fixtures.js";
import { MIN_WEIGHT_UPDATE_SAMPLE } from "../src/constants.js";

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
