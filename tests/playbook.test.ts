import { describe, expect, it } from "vitest";
import {
  MIN_VALIDATION_SAMPLE,
  OrderFlowEngine,
  RiskEngine,
  TradeDecision,
  UniversalAnalysisPipeline,
  formatCompleteness,
  formatDecisionCard,
} from "../src/index.js";
import { AS_OF, cryptoSnapshot, forexSnapshot, gbpnzd } from "./fixtures.js";

describe("DataCompletenessEngine via pipeline", () => {
  it("lists optional gaps instead of inventing funding, IV, or tape", () => {
    const report = new UniversalAnalysisPipeline().analyze(forexSnapshot(), { asOf: AS_OF });
    const fields = report.completeness.optional.map((g) => g.field);
    expect(fields).toContain("funding");
    expect(fields).toContain("impliedVolatility");
    expect(fields).toContain("orderFlow");
    expect(report.completeness.critical).toEqual([]);
    expect(formatCompleteness(report.completeness)).toMatch(/not filled with synthetic values/);
    expect(report.orderFlow.alignment).toBe("MISSING");
    expect(report.volatility.missing).toContain("implied volatility");
    expect(report.risk.kellyFraction).toBeUndefined();
    expect(report.waitConditions).toEqual([]);
  });

  it("records a critical candle gap and wait list when HTF series is empty", () => {
    const snap = forexSnapshot();
    snap.candles = {};
    const report = new UniversalAnalysisPipeline().analyze(snap, { asOf: AS_OF });
    expect(report.decision).toBe(TradeDecision.NO_TRADE);
    expect(report.completeness.critical.some((g) => g.field === "higher-timeframe candles")).toBe(true);
    expect(report.waitConditions.some((w) => w.gate.includes("data") || w.gate === "insufficient_data")).toBe(true);
    expect(formatDecisionCard(report)).toMatch(/WAIT:/);
  });
});

describe("OrderFlowEngine", () => {
  it("does not invent tape, and opposed tape does not veto a coherent LONG", () => {
    expect(new OrderFlowEngine().evaluate(forexSnapshot()).alignment).toBe("MISSING");

    const pipeline = new UniversalAnalysisPipeline();
    const crypto = pipeline.analyze(cryptoSnapshot(), { asOf: AS_OF });
    expect(crypto.orderFlow.alignment).toBe("POSITIVE");

    const opposed = forexSnapshot();
    opposed.orderFlow = {
      imbalance: -0.8,
      source: opposed.quote.source,
    };
    const report = pipeline.analyze(opposed, { asOf: AS_OF });
    expect(report.decision).toBe(TradeDecision.LONG);
    expect(report.waitConditions.some((w) => w.gate === "order_flow")).toBe(true);
  });
});

describe("RiskEngine Kelly identity", () => {
  it("computes Kelly only from a sufficient supplied sample and does not resize from it", () => {
    const engine = new RiskEngine();
    const levels = {
      direction: TradeDecision.LONG,
      entry: 2,
      stop: 1.9,
      targets: [2.15],
      riskReward: 1.5,
      invalidation: 1.9,
      entryZone: { low: 1.97, high: 2 },
    };
    const without = engine.plan({
      instrument: gbpnzd,
      account: { equity: 100_000, currency: "NZD", riskPerTrade: 0.01 },
      levels,
      costs: { spread: 0.0001, commission: 0, slippage: 0, currency: "NZD" },
    });
    expect(without.kellyFraction).toBeUndefined();
    expect(without.notes.join(" ")).toMatch(/Kelly fraction not computed/);

    const withStats = engine.plan({
      instrument: gbpnzd,
      account: { equity: 100_000, currency: "NZD", riskPerTrade: 0.01 },
      levels,
      costs: { spread: 0.0001, commission: 0, slippage: 0, currency: "NZD" },
      stats: {
        sampleSize: MIN_VALIDATION_SAMPLE,
        winRate: 0.55,
        averageWinR: 1.5,
        averageLossR: 1,
      },
    });
    expect(withStats.kellyFraction).toBeCloseTo(0.25, 5);
    expect(withStats.positionSize).toBe(without.positionSize);
    expect(withStats.notes.join(" ")).toMatch(/not a forecast/);
  });
});
