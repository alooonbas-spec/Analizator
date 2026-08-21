import { describe, expect, it } from "vitest";
import {
  CostEngine,
  InstrumentComparer,
  LiquidityEngine,
  ScenarioMonitor,
  ScenarioStatus,
  TradeDecision,
  UniversalAnalysisPipeline,
  formatComparison,
  formatDecisionCard,
  formatRecheck,
} from "../src/index.js";
import { AS_OF, bondSnapshot, cryptoSnapshot, forexSnapshot, nvdaSnapshot, usdjpySnapshot, usoilSnapshot } from "./fixtures.js";

describe("CostEngine", () => {
  it("does not invent funding or swap, and treats supplied funding as signed carry", () => {
    const engine = new CostEngine();
    const vol = { bucket: "NORMAL" as const, atr: 0.02, missing: [] };
    const base = forexSnapshot();
    const without = engine.evaluate({ snapshot: base, volatility: vol });
    expect(without.components.funding).toBeUndefined();
    expect(without.components.swap).toBeUndefined();

    const creditSnap = forexSnapshot();
    creditSnap.costs = { ...creditSnap.costs, funding: -0.5 };
    const credit = engine.evaluate({ snapshot: creditSnap, volatility: vol });
    expect(credit.components.funding).toBe(-0.5);
    expect(credit.totalAbsolute).toBeLessThan(without.totalAbsolute);

    const debitSnap = forexSnapshot();
    debitSnap.costs = { ...debitSnap.costs, funding: 0.5 };
    const debit = engine.evaluate({ snapshot: debitSnap, volatility: vol });
    expect(debit.totalAbsolute).toBeGreaterThan(without.totalAbsolute);
  });
});

describe("LiquidityEngine", () => {
  it("exposes supplied zones and HVN and does not invent them when missing", () => {
    const engine = new LiquidityEngine();
    const withZones = forexSnapshot();
    const zone = withZones.liquidity?.zones?.[0]?.price;
    expect(zone).toBeDefined();
    expect(engine.keyPrices(withZones)).toContain(zone);
    expect(engine.keyPrices(withZones)).toContain(withZones.quote.price);

    const bare = cryptoSnapshot();
    delete bare.liquidity?.zones;
    delete bare.liquidity?.volumeProfile;
    expect(engine.keyPrices(bare)).toEqual([]);
    expect(engine.evaluate(bare).assessments[0]?.notes.join(" ")).toMatch(/not invented/);
  });
});

describe("ScenarioMonitor", () => {
  it("invalidates only when the caller-supplied price crosses the stated level", () => {
    const pipeline = new UniversalAnalysisPipeline();
    const previous = pipeline.analyze(forexSnapshot(), { asOf: AS_OF });
    expect(previous.decision).toBe(TradeDecision.LONG);
    expect(previous.invalidation).toBeDefined();
    const monitor = new ScenarioMonitor();

    const still = monitor.recheck(previous, forexSnapshot());
    expect(still.status).toBe(ScenarioStatus.STILL_VALID);
    expect(formatRecheck(still)).toMatch(/does not fetch a live price/);

    const brokenSnap = forexSnapshot();
    brokenSnap.quote = { ...brokenSnap.quote, price: previous.invalidation! - 0.01 };
    const broken = monitor.recheck(previous, brokenSnap);
    expect(broken.status).toBe(ScenarioStatus.INVALIDATED);

    expect(monitor.recheck(previous, cryptoSnapshot()).status).toBe(ScenarioStatus.INSUFFICIENT);
  });
});

describe("InstrumentComparer", () => {
  it("ranks agreement for review and refuses to call that a pair trade", () => {
    const pipeline = new UniversalAnalysisPipeline();
    const result = new InstrumentComparer().compare(
      pipeline.analyze(forexSnapshot(), { asOf: AS_OF }),
      pipeline.analyze(bondSnapshot(), { asOf: AS_OF }),
    );
    expect(result.higherAgreement).toBe("GBPNZD");
    expect(result.notes.join(" ")).toMatch(/does not create a pair trade/);
    expect(formatComparison(result)).toMatch(/Higher agreement \(review only\)/);
  });
});

describe("additional fixtures and card gates", () => {
  it("runs USDJPY, USOIL, and NVDA through the same pipeline", () => {
    const pipeline = new UniversalAnalysisPipeline();
    const yen = pipeline.analyze(usdjpySnapshot(), { asOf: AS_OF });
    const oil = pipeline.analyze(usoilSnapshot(), { asOf: AS_OF });
    const chip = pipeline.analyze(nvdaSnapshot(), { asOf: AS_OF });
    expect(yen.assetClass).toBe("FOREX");
    expect(oil.profile.relevantFundamentals).toContain("inventories");
    expect(chip.profile.relevantFundamentals).toContain("earnings");
    expect(["LONG", "SHORT", "NO_TRADE"]).toContain(yen.decision);
    expect(["LONG", "SHORT", "NO_TRADE"]).toContain(oil.decision);
    expect(["LONG", "SHORT", "NO_TRADE"]).toContain(chip.decision);
  });

  it("prints entry gates, costs, and supplied liquidity levels on the card", () => {
    const snap = forexSnapshot();
    const report = new UniversalAnalysisPipeline().analyze(snap, { asOf: AS_OF });
    const zone = snap.liquidity?.zones?.[0]?.price;
    expect(zone).toBeDefined();
    expect(report.keyLevels).toContain(zone);
    expect(report.liquidityLevels).toContain(zone);
    const card = formatDecisionCard(report);
    expect(card).toMatch(/LIQUIDITY LEVELS:/);
    expect(card).toMatch(/ENTRY GATES:/);
    expect(card).toMatch(/COSTS:/);
      expect(card).toMatch(/not supplied \(not invented\): funding, swap/);
    expect(card).toMatch(/SIZE:/);
    expect(card).toMatch(/DATA:/);
  });
});
