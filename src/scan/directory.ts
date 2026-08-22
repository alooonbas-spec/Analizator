import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { marketSnapshotSchema } from "../schemas/index.js";
import type { MarketSnapshot } from "../types/market.js";
import type { BacktestResult } from "../interfaces/execution.js";

/**
 * Loads MarketSnapshot JSON files from a directory. Empty directories stay
 * empty — the loader does not invent snapshots.
 */
export function loadSnapshotsFromDir(dir: string): MarketSnapshot[] {
  const names = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort();
  return names.map((name) => {
    const raw = JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown;
    return marketSnapshotSchema.parse(raw) as MarketSnapshot;
  });
}

export function formatWalk(result: BacktestResult): string {
  const lines = result.reports.map((report) => {
    return `${report.asOf.toISOString()}  ${pad(report.instrument.symbol, 10)}${pad(report.decision, 12)}${report.confidence.toFixed(0)}`;
  });
  return [
    `WALK ${result.reports.length} supplied snapshots`,
    ...lines,
    `MIX LONG=${result.mix.LONG} SHORT=${result.mix.SHORT} NO_TRADE=${result.mix.NO_TRADE}`,
    ...result.notes.map((note) => `  ${note}`),
  ].join("\n");
}

function pad(value: string, width: number): string {
  return value.length >= width ? `${value.slice(0, width - 1)} ` : value.padEnd(width);
}
