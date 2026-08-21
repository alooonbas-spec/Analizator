import { POOR_LIQUIDITY_SCORE } from "../constants.js";
import type { EngineScore } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import { TimeHorizon } from "../types/enums.js";
import { assessment, scoreFromAssessments } from "./scoring.js";

export class LiquidityEngine {
  evaluate(snapshot: MarketSnapshot): EngineScore {
    const liq = snapshot.liquidity;
    if (!liq) {
      return scoreFromAssessments("liquidity", [], ["liquidity observation"]);
    }
    const notes: string[] = [];
    if (liq.volume === undefined) {
      notes.push("volume not supplied — not invented");
    }
    if (liq.openInterest === undefined) {
      notes.push("open interest not supplied — not invented");
    }
    if (liq.volumeProfile === undefined) {
      notes.push("volume profile not supplied — not invented");
    } else {
      const hvn = highestVolumeNode(liq.volumeProfile);
      if (hvn) {
        notes.push(`HVN at ${hvn.price} from supplied volume profile`);
      }
    }
    if (liq.zones === undefined || liq.zones.length === 0) {
      notes.push("liquidity zones not supplied — not invented");
    } else {
      notes.push(`liquidity zones supplied: ${liq.zones.map((z) => z.label).join(", ")}`);
    }
    const score = liq.liquidityScore;
    const spread = liq.spread ?? snapshot.costs.spread;
    const signed = score === undefined ? 0 : (score - 50) / 50;
    const assessments = [
      assessment({
        name: "liquidity",
        signed,
        importance: 70,
        confidence: score === undefined ? 20 : liq.source.reliability * 100,
        timeHorizon: TimeHorizon.IMMEDIATE,
        source: liq.source,
        timestamp: liq.source.timestamp,
        notes: [
          ...notes,
          `spread=${spread}`,
          score !== undefined ? `liquidityScore=${score}` : "liquidityScore missing",
          score !== undefined && score < POOR_LIQUIDITY_SCORE ? "poor liquidity" : "liquidity usable or unknown",
        ],
      }),
    ];
    const missing = [];
    if (score === undefined) {
      missing.push("liquidityScore");
    }
    return scoreFromAssessments("liquidity", assessments, missing);
  }

  scoreValue(snapshot: MarketSnapshot): number | undefined {
    return snapshot.liquidity?.liquidityScore ?? snapshot.instrument.liquidity;
  }

  /**
   * Prices taken only from caller-supplied zones / volume profile.
   * Empty when those series are missing — the engine does not infer pools.
   */
  keyPrices(snapshot: MarketSnapshot): number[] {
    const prices: number[] = [];
    for (const zone of snapshot.liquidity?.zones ?? []) {
      prices.push(zone.price);
    }
    const hvn = highestVolumeNode(snapshot.liquidity?.volumeProfile);
    if (hvn) {
      prices.push(hvn.price);
    }
    return prices;
  }
}

function highestVolumeNode(
  profile: ReadonlyArray<{ price: number; volume: number }> | undefined,
): { price: number; volume: number } | undefined {
  if (!profile || profile.length === 0) {
    return undefined;
  }
  let best = profile[0];
  if (!best) {
    return undefined;
  }
  for (const bin of profile) {
    if (bin.volume > best.volume) {
      best = bin;
    }
  }
  return best;
}
