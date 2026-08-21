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
}
