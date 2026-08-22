import { describe, expect, it } from "vitest";
import { CandleReplay, SnapshotWalkForward, UniversalAnalysisPipeline, formatReplay, sliceSnapshotAsOf } from "../src/index.js";
import { AS_OF, forexSnapshot } from "./fixtures.js";

describe("sliceSnapshotAsOf", () => {
  it("uses the closed bar's price instead of the terminal quote and drops later prints", () => {
    const snap = forexSnapshot();
    const series = snap.candles.D1 ?? [];
    const bar = series[24];
    expect(bar).toBeDefined();
    const sliced = sliceSnapshotAsOf(snap, bar!.closeTime, "D1");
    expect(sliced.quote.price).toBe(bar!.close);
    expect(sliced.quote.price).not.toBe(snap.quote.price);
    expect(sliced.candles.D1).toHaveLength(25);
    expect(sliced.fundamentals.length).toBeGreaterThan(0);
    expect(snap.quote.price).toBe(forexSnapshot().quote.price);

    snap.macro.push({
      name: "future print",
      actual: 1,
      importance: 90,
      timestamp: AS_OF,
      source: snap.quote.source,
    });
    const early = sliceSnapshotAsOf(snap, bar!.closeTime, "D1");
    expect(early.macro.some((item) => item.name === "future print")).toBe(false);
    expect(() => sliceSnapshotAsOf(snap, new Date(0), "D1")).toThrow(/refusing to reuse the terminal quote/);
  });
});

describe("CandleReplay", () => {
  it("replays supplied D1 bars without treating the mix as an edge", () => {
    const result = new CandleReplay(new UniversalAnalysisPipeline()).run(forexSnapshot(), {
      timeframe: "D1",
      minBars: 20,
      step: 15,
      limit: 4,
    });
    expect(result.reports.length).toBeGreaterThan(0);
    expect(result.reports.length).toBeLessThanOrEqual(4);
    const mixTotal = result.mix.LONG + result.mix.SHORT + result.mix.NO_TRADE;
    expect(mixTotal).toBe(result.reports.length);
    expect(result.notes.join(" ")).toMatch(/not a proof of edge/);
    expect(formatReplay(result)).toMatch(/MIX LONG=/);
    const series = forexSnapshot().candles.D1 ?? [];
    for (const report of result.reports) {
      const bar = series.find((c) => c.closeTime.getTime() === report.asOf.getTime());
      expect(bar).toBeDefined();
      expect(report.currentPrice).toBe(bar!.close);
    }
  });
});

describe("SnapshotWalkForward mix", () => {
  it("counts decisions on caller-supplied snapshots without claiming expectancy", () => {
    const result = new SnapshotWalkForward(new UniversalAnalysisPipeline()).run([forexSnapshot(), forexSnapshot()]);
    expect(result.mix.LONG + result.mix.SHORT + result.mix.NO_TRADE).toBe(2);
    expect(result.notes.join(" ")).toMatch(/not a proof of edge/);
  });
});
