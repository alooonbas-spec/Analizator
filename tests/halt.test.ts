import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DrawdownHalt,
  SnapshotWalkForward,
  TradeDecision,
  UniversalAnalysisPipeline,
  formatWalk,
  loadSnapshotsFromDir,
} from "../src/index.js";
import { AS_OF, forexSnapshot } from "./fixtures.js";
import type { ClosedTrade } from "../src/index.js";

function losingTrade(id: string, r: number, closedAt: Date): ClosedTrade {
  return {
    id,
    instrument: "GBPNZD",
    assetClass: "FOREX",
    timeframe: "H1",
    strategy: "SWING",
    regime: "TREND_UP",
    confidence: 60,
    direction: "LONG",
    entry: 2.1,
    stop: 2.09,
    exit: 2.09,
    pnl: r * 100,
    r,
    mae: 1,
    mfe: 0.1,
    durationMs: 3_600_000,
    slippage: 0,
    commission: 0,
    reasonForEntry: "test",
    reasonForExit: "stop",
    ruleViolations: [],
    openedAt: AS_OF,
    closedAt,
  };
}

describe("DrawdownHalt", () => {
  it("does not infer a halt from an empty journal and flags a deep supplied drawdown", () => {
    const halt = new DrawdownHalt();
    const empty = halt.check([]);
    expect(empty.halt).toBe(false);
    expect(empty.reason).toMatch(/not inferred/);

    const trades = Array.from({ length: 10 }, (_, i) => losingTrade(String(i), -1, new Date(AS_OF.getTime() + i * 60_000)));
    const deep = halt.check(trades, -8);
    expect(deep.halt).toBe(true);
    expect(deep.drawdownR).toBeLessThanOrEqual(-8);
  });
});

describe("caller halt option", () => {
  it("forces NO_TRADE when the caller imposes a halt", () => {
    const report = new UniversalAnalysisPipeline().analyze(forexSnapshot(), {
      asOf: AS_OF,
      halt: true,
      haltReason: "journal drawdown halt",
    });
    expect(report.decision).toBe(TradeDecision.NO_TRADE);
    expect(report.noTradeConditions.some((r) => r.code === "execution_risk")).toBe(true);
  });
});

describe("loadSnapshotsFromDir", () => {
  it("loads caller JSON in order and does not invent files", () => {
    const dir = mkdtempSync(join(tmpdir(), "ume-walk-"));
    expect(loadSnapshotsFromDir(dir)).toEqual([]);
    writeFileSync(join(dir, "b.json"), JSON.stringify(forexSnapshot()));
    mkdirSync(join(dir, "nested"));
    const loaded = loadSnapshotsFromDir(dir);
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.instrument.symbol).toBe("GBPNZD");
    const walked = new SnapshotWalkForward(new UniversalAnalysisPipeline()).run(loaded);
    expect(formatWalk(walked)).toMatch(/WALK 1 supplied snapshots/);
    expect(walked.notes.join(" ")).toMatch(/not a proof of edge/);
  });
});
