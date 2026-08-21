import {
  LONG_NET_THRESHOLD,
  SHORT_NET_THRESHOLD,
  STANCE_CONFIDENCE_FLOOR,
  STRONG_CONFIDENCE_FLOOR,
  STRONG_NET_THRESHOLD,
} from "../constants.js";
import type { AssetClassAdapter, WeightingContext } from "../adapters/types.js";
import { FactorKey, Stance } from "../types/enums.js";
import type { EngineScore, FactorWeightMap, WeightedScores } from "../types/analysis.js";
import { clamp } from "../util/math.js";

export class DynamicWeightingEngine {
  weights(adapter: AssetClassAdapter, context: WeightingContext): FactorWeightMap {
    const base = adapter.defaultWeights(context);
    if (context.eventRisk >= 70) {
      base[FactorKey.EVENT_RISK] *= 1.5;
    }
    if (context.tradingStyle === "SCALPING" || context.tradingStyle === "DAY_TRADING") {
      base[FactorKey.STRUCTURE] *= 1.2;
      base[FactorKey.LIQUIDITY] *= 1.2;
      base[FactorKey.VOLATILITY] *= 1.1;
    }
    if (context.tradingStyle === "POSITIONAL" || context.tradingStyle === "INVESTING") {
      base[FactorKey.FUNDAMENTAL] *= 1.3;
      base[FactorKey.MACRO] *= 1.2;
    }
    const total = Object.values(base).reduce((s, v) => s + v, 0);
    for (const key of Object.keys(base) as FactorKey[]) {
      base[key] = base[key] / total;
    }
    return base;
  }
}

export class SignalEngine {
  combine(byFactor: Record<FactorKey, EngineScore>, weights: FactorWeightMap): WeightedScores {
    let bull = 0;
    let bear = 0;
    let neutral = 0;
    let confidence = 0;
    let directionalWeight = 0;
    let confidenceWeight = 0;
    for (const key of Object.values(FactorKey)) {
      const score = byFactor[key];
      const w = weights[key] ?? 0;
      if (!score || w <= 0) {
        continue;
      }
      if (score.sufficiency === "INSUFFICIENT") {
        confidenceWeight += w * 0.25;
        continue;
      }
      const usable = score.sufficiency === "PARTIAL" ? 0.7 : 1;
      confidence += score.confidence * w * usable;
      confidenceWeight += w * usable;
      const directional = score.bull + score.bear;
      if (directional < 1) {
        neutral += score.neutral * w * usable;
        continue;
      }
      bull += score.bull * w * usable;
      bear += score.bear * w * usable;
      neutral += score.neutral * w * usable;
      directionalWeight += w * usable;
    }
    if (confidenceWeight === 0) {
      return {
        weights,
        byFactor,
        bull: 0,
        bear: 0,
        neutral: 100,
        net: 0,
        confidence: 0,
        stance: Stance.NO_TRADE,
      };
    }
    const b = directionalWeight === 0 ? 0 : clamp(bull / directionalWeight);
    const s = directionalWeight === 0 ? 0 : clamp(bear / directionalWeight);
    const n = clamp(neutral / confidenceWeight);
    const net = b - s;
    const conf = clamp(confidence / confidenceWeight);
    return {
      weights,
      byFactor,
      bull: b,
      bear: s,
      neutral: n,
      net,
      confidence: conf,
      stance: stanceFrom(net, conf),
    };
  }
}

function stanceFrom(net: number, confidence: number): Stance {
  if (confidence < STANCE_CONFIDENCE_FLOOR) {
    return Stance.NEUTRAL;
  }
  if (net >= STRONG_NET_THRESHOLD && confidence >= STRONG_CONFIDENCE_FLOOR) {
    return Stance.STRONG_LONG;
  }
  if (net <= -STRONG_NET_THRESHOLD && confidence >= STRONG_CONFIDENCE_FLOOR) {
    return Stance.STRONG_SHORT;
  }
  if (net >= LONG_NET_THRESHOLD) {
    return Stance.LONG;
  }
  if (net <= SHORT_NET_THRESHOLD) {
    return Stance.SHORT;
  }
  return Stance.NEUTRAL;
}
