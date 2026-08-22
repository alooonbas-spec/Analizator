import type { OrderFlowReading } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";

/**
 * Reads caller-supplied tape metrics only. Missing order flow is omitted,
 * never synthesized from candles or volume.
 */
export class OrderFlowEngine {
  evaluate(snapshot: MarketSnapshot): OrderFlowReading {
    const flow = snapshot.orderFlow;
    if (!flow) {
      return { alignment: "MISSING", notes: ["order flow not supplied — not invented from OHLC"] };
    }
    const signed = signedFromFlow(flow.imbalance, flow.delta, flow.cumulativeDelta, flow.bidVolume, flow.askVolume);
    if (signed === undefined) {
      return {
        alignment: "INSUFFICIENT",
        notes: ["order flow object present but no imbalance/delta/CVD/book — fields not invented"],
      };
    }
    const alignment = signed > 0.15 ? "POSITIVE" : signed < -0.15 ? "NEGATIVE" : "NEUTRAL";
    const notes = [
      flow.notes ?? `signed=${signed.toFixed(2)} from supplied tape fields`,
      "order flow is a confirmation overlay, not a BUY/SELL rule",
    ];
    return { alignment, signed, notes };
  }
}

function signedFromFlow(
  imbalance?: number,
  delta?: number,
  cvd?: number,
  bid?: number,
  ask?: number,
): number | undefined {
  if (imbalance !== undefined) {
    return clampUnit(imbalance);
  }
  if (delta !== undefined && delta !== 0) {
    return clampUnit(Math.tanh(delta));
  }
  if (cvd !== undefined && cvd !== 0) {
    return clampUnit(Math.tanh(cvd));
  }
  if (bid !== undefined && ask !== undefined && bid + ask > 0) {
    return clampUnit((ask - bid) / (ask + bid));
  }
  return undefined;
}

function clampUnit(value: number): number {
  if (value > 1) {
    return 1;
  }
  if (value < -1) {
    return -1;
  }
  return value;
}
