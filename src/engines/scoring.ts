import { SCORE_MAX } from "../constants.js";
import { BiasDirection, DataSufficiency, TimeHorizon } from "../types/enums.js";
import type { EngineScore, FactorAssessment } from "../types/analysis.js";
import type { DataSourceRef } from "../types/market.js";
import { clamp } from "../util/math.js";

export function emptyScore(engine: string, missing: string[]): EngineScore {
  return {
    engine,
    bull: 0,
    bear: 0,
    neutral: 100,
    net: 0,
    confidence: 0,
    assessments: [],
    missing,
    sufficiency: missing.length === 0 ? DataSufficiency.SUFFICIENT : DataSufficiency.INSUFFICIENT,
  };
}

export function scoreFromAssessments(engine: string, assessments: FactorAssessment[], missing: string[]): EngineScore {
  if (assessments.length === 0) {
    return {
      ...emptyScore(engine, missing),
      sufficiency: missing.length > 0 ? DataSufficiency.INSUFFICIENT : DataSufficiency.PARTIAL,
    };
  }
  let bull = 0;
  let bear = 0;
  let weight = 0;
  let conf = 0;
  for (const item of assessments) {
    const w = (item.importance / SCORE_MAX) * (item.confidence / SCORE_MAX);
    if (item.direction === BiasDirection.POSITIVE) {
      bull += item.strength * w;
    } else if (item.direction === BiasDirection.NEGATIVE) {
      bear += item.strength * w;
    }
    weight += w;
    conf += item.confidence * w;
  }
  if (weight === 0) {
    return {
      engine,
      bull: 0,
      bear: 0,
      neutral: 100,
      net: 0,
      confidence: 0,
      assessments,
      missing,
      sufficiency: missing.length > 0 ? DataSufficiency.PARTIAL : DataSufficiency.SUFFICIENT,
    };
  }
  const b = clamp(bull / weight);
  const s = clamp(bear / weight);
  const mixed = assessments.some((a) => a.direction === BiasDirection.MIXED);
  const sufficiency =
    missing.length === 0
      ? DataSufficiency.SUFFICIENT
      : assessments.length > 0
        ? DataSufficiency.PARTIAL
        : DataSufficiency.INSUFFICIENT;
  return {
    engine,
    bull: b,
    bear: s,
    neutral: clamp(SCORE_MAX - Math.max(b, s) + (mixed ? 10 : 0)),
    net: b - s,
    confidence: clamp(conf / weight),
    assessments,
    missing,
    sufficiency,
  };
}

export function assessment(input: {
  name: string;
  signed: number;
  importance: number;
  confidence: number;
  timeHorizon?: TimeHorizon;
  source: DataSourceRef;
  timestamp: Date;
  notes?: string[];
  expectedImpact?: number;
  actualImpact?: number;
}): FactorAssessment {
  const direction =
    input.signed > 0.08 ? BiasDirection.POSITIVE : input.signed < -0.08 ? BiasDirection.NEGATIVE : BiasDirection.NEUTRAL;
  return {
    name: input.name,
    direction,
    strength: clamp(Math.abs(input.signed) * 100),
    importance: clamp(input.importance),
    confidence: clamp(input.confidence),
    timeHorizon: input.timeHorizon ?? TimeHorizon.MEDIUM,
    source: input.source,
    timestamp: input.timestamp,
    expectedImpact: input.expectedImpact,
    actualImpact: input.actualImpact,
    notes: input.notes ?? [],
  };
}

export function biasFromNet(net: number): BiasDirection {
  if (net > 12) {
    return BiasDirection.POSITIVE;
  }
  if (net < -12) {
    return BiasDirection.NEGATIVE;
  }
  if (Math.abs(net) < 4) {
    return BiasDirection.NEUTRAL;
  }
  return BiasDirection.MIXED;
}
