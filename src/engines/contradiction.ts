import { CONTRADICTION_CONFIDENCE_HAIRCUT, CRITICAL_CONTRADICTION_GAP } from "../constants.js";
import { FactorKey } from "../types/enums.js";
import type { EngineScore, WeightedScores } from "../types/analysis.js";

export interface Contradiction {
  left: string;
  right: string;
  gap: number;
  critical: boolean;
  detail: string;
}

export class ContradictionEngine {
  inspect(scores: WeightedScores): { contradictions: Contradiction[]; confidence: number; critical: boolean } {
    const pairs: Array<[FactorKey, FactorKey]> = [
      [FactorKey.FUNDAMENTAL, FactorKey.STRUCTURE],
      [FactorKey.MACRO, FactorKey.LIQUIDITY],
      [FactorKey.REGIME, FactorKey.EVENT_RISK],
      [FactorKey.SENTIMENT, FactorKey.FUNDAMENTAL],
      [FactorKey.INTERMARKET, FactorKey.STRUCTURE],
    ];
    const contradictions: Contradiction[] = [];
    for (const [a, b] of pairs) {
      const left = scores.byFactor[a];
      const right = scores.byFactor[b];
      if (!left || !right) {
        continue;
      }
      const found = conflict(left, right);
      if (found) {
        contradictions.push(found);
      }
    }
    const critical = contradictions.some((c) => c.critical);
    const haircut = contradictions.length * CONTRADICTION_CONFIDENCE_HAIRCUT;
    const confidence = Math.max(0, scores.confidence - haircut);
    return { contradictions, confidence, critical };
  }
}

function conflict(left: EngineScore, right: EngineScore): Contradiction | undefined {
  if (left.sufficiency === "INSUFFICIENT" || right.sufficiency === "INSUFFICIENT") {
    return undefined;
  }
  const gap = left.net - right.net;
  if (Math.abs(gap) < 25) {
    return undefined;
  }
  const opposite = (left.net > 12 && right.net < -12) || (left.net < -12 && right.net > 12);
  if (!opposite) {
    return undefined;
  }
  return {
    left: left.engine,
    right: right.engine,
    gap: Math.abs(gap),
    critical: Math.abs(gap) >= CRITICAL_CONTRADICTION_GAP,
    detail: `${left.engine} net ${left.net.toFixed(1)} vs ${right.engine} net ${right.net.toFixed(1)}`,
  };
}
