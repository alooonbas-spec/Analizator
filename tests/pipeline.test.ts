import { describe, expect, it } from "vitest";
import { UniversalAnalysisPipeline, DataSufficiency, TradeDecision } from "../src/index.js";
import {
  forexSnapshot,
  cryptoSnapshot,
  commoditySnapshot,
  equitySnapshot,
  bondSnapshot,
  indexSnapshot,
  etfSnapshot,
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
    snap.instrument.spread = 50;
    snap.costs.spread = 50;
    const report = engine.analyze(snap, { asOf: AS_OF });
    expect(report.decision).toBe(TradeDecision.NO_TRADE);
    expect(report.costs.veto).toBe(true);
  });
});
