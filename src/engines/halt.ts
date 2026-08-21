import { PerformanceEngine, type ClosedTrade } from "./performance.js";

/** Default halt bound in R. Beyond this, the book is treated as regime-fragile. */
export const DEFAULT_DRAWDOWN_HALT_R = -8;

/**
 * Halt is derived only from caller-supplied closed trades.
 * An empty journal is not inferred as "safe to trade".
 */
export class DrawdownHalt {
  constructor(private readonly performance = new PerformanceEngine()) {}

  check(
    trades: readonly ClosedTrade[],
    thresholdR = DEFAULT_DRAWDOWN_HALT_R,
  ): { halt: boolean; drawdownR?: number; sampleSize: number; reason: string } {
    if (trades.length === 0) {
      return {
        halt: false,
        sampleSize: 0,
        reason: "no closed trades supplied — halt is not inferred from an empty journal",
      };
    }
    const slice = this.performance.summarize(trades);
    const drawdownR = slice.maxDrawdown;
    if (drawdownR !== undefined && drawdownR <= thresholdR) {
      return {
        halt: true,
        drawdownR,
        sampleSize: slice.sampleSize,
        reason: `drawdown ${drawdownR.toFixed(2)} R is at or beyond ${thresholdR} R — halt until review`,
      };
    }
    return {
      halt: false,
      drawdownR,
      sampleSize: slice.sampleSize,
      reason: "drawdown is inside the supplied halt bound",
    };
  }
}
