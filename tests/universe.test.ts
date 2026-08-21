import { describe, expect, it } from "vitest";
import {
  TradeDecision,
  UniverseScanner,
  UniversalAnalysisPipeline,
  formatDecisionCard,
  formatUniverseTable,
} from "../src/index.js";
import { AS_OF, cryptoSnapshot, forexSnapshot } from "./fixtures.js";

describe("UniverseScanner", () => {
  it("reviews a caller-supplied universe without inventing extra instruments", () => {
    const engine = new UniversalAnalysisPipeline();
    const scanner = new UniverseScanner(engine);
    const thin = forexSnapshot();
    thin.candles = {};
    const rows = scanner.scan([thin, forexSnapshot(), cryptoSnapshot()], { asOf: AS_OF });
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((r) => r.symbol))).toEqual(new Set(["GBPNZD", "BTCUSD"]));

    const firstNoTrade = rows.findIndex((r) => r.decision === TradeDecision.NO_TRADE);
    const lastActionable = rows.reduce((acc, r, i) => (r.decision === TradeDecision.NO_TRADE ? acc : i), -1);
    expect(firstNoTrade).toBeGreaterThan(lastActionable);

    const table = formatUniverseTable(rows);
    expect(table).toMatch(/Not a forecast ranking/);
    expect(table).toMatch(/GBPNZD/);
  });
});

describe("formatDecisionCard", () => {
  it("prints session context and the FACT → SCENARIO chain", () => {
    const report = new UniversalAnalysisPipeline().analyze(forexSnapshot(), { asOf: AS_OF });
    const card = formatDecisionCard(report);
    expect(card).toMatch(/SESSION: London \(in session\)/);
    expect(card).toMatch(/FACT:/);
    expect(card).toMatch(/INTERPRETATION:/);
    expect(card).toMatch(/TRANSMISSION:/);
    expect(card).toMatch(/MARKET IMPACT:/);
    expect(card).toMatch(/TECHNICAL:/);
    expect(card).toMatch(/SCENARIO:/);
    expect(card).toMatch(/Decision-support/);
  });
});
