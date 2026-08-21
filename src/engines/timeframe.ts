import { MIN_STRUCTURE_CANDLES } from "../constants.js";
import type { TimeframeSpec } from "../types/instrument.js";
import type { StructureSnapshot } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import { MarketStructureEngine } from "./structure.js";

export class MultiTimeframeEngine {
  constructor(private readonly structure = new MarketStructureEngine()) {}

  analyze(
    snapshot: MarketSnapshot,
    timeframes: readonly TimeframeSpec[],
  ): { byTf: Record<string, StructureSnapshot>; higher?: StructureSnapshot; middle?: StructureSnapshot; lower?: StructureSnapshot } {
    const byTf: Record<string, StructureSnapshot> = {};
    for (const tf of timeframes) {
      const candles = snapshot.candles[tf.id];
      if (!candles || candles.length < MIN_STRUCTURE_CANDLES) {
        continue;
      }
      const snap = this.structure.analyze(tf.id, candles);
      if (snap) {
        byTf[tf.id] = snap;
      }
    }
    const higher = firstRole(timeframes, byTf, "HIGHER");
    const middle = firstRole(timeframes, byTf, "MIDDLE");
    const lower = firstRole(timeframes, byTf, "LOWER");
    return { byTf, higher, middle, lower };
  }
}

function firstRole(
  timeframes: readonly TimeframeSpec[],
  byTf: Record<string, StructureSnapshot>,
  role: TimeframeSpec["role"],
): StructureSnapshot | undefined {
  for (const tf of timeframes) {
    if (tf.role === role && byTf[tf.id]) {
      return byTf[tf.id];
    }
  }
  return undefined;
}
