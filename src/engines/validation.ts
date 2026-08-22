import { MIN_VALIDATION_SAMPLE, MIN_WEIGHT_UPDATE_SAMPLE } from "../constants.js";
import type { FactorWeightMap } from "../types/analysis.js";
import type { ClosedTrade } from "./performance.js";

export interface ValidationFlags {
  lookAheadBias?: boolean;
  survivorshipBias?: boolean;
  costsIncluded?: boolean;
  slippageIncluded?: boolean;
}

export interface ValidationReport {
  passed: boolean;
  sampleSize: number;
  outOfSampleSize: number;
  reasons: string[];
}

export class ModelValidationEngine {
  validate(input: {
    inSample: readonly ClosedTrade[];
    outOfSample: readonly ClosedTrade[];
    flags?: ValidationFlags;
    maxDrawdownR?: number;
  }): ValidationReport {
    const reasons: string[] = [];
    let ok = true;
    const oos = input.outOfSample.length;
    if (oos < MIN_VALIDATION_SAMPLE) {
      reasons.push(`out-of-sample size ${oos} < ${MIN_VALIDATION_SAMPLE} — strategy is not marked effective`);
      ok = false;
    }
    if (input.flags?.lookAheadBias) {
      reasons.push("look-ahead bias flag is set");
      ok = false;
    }
    if (input.flags?.survivorshipBias) {
      reasons.push("survivorship bias flag is set");
      ok = false;
    }
    if (input.flags?.costsIncluded === false) {
      reasons.push("transaction costs not included");
      ok = false;
    }
    if (input.flags?.slippageIncluded === false) {
      reasons.push("slippage not included");
      ok = false;
    }
    if (input.maxDrawdownR !== undefined && input.maxDrawdownR < -8) {
      reasons.push(`drawdown ${input.maxDrawdownR} R is regime-fragile`);
      ok = false;
    }
    reasons.push("historical pattern is not a guaranteed future result");
    reasons.push("weights must not be fit exclusively to in-sample data");
    return {
      passed: ok,
      sampleSize: input.inSample.length,
      outOfSampleSize: oos,
      reasons,
    };
  }
}

export class AdaptiveLearningEngine {
  propose(input: {
    closedTrades: readonly ClosedTrade[];
    current: FactorWeightMap;
  }): { updated: boolean; weights: FactorWeightMap; reason: string } {
    if (input.closedTrades.length < MIN_WEIGHT_UPDATE_SAMPLE) {
      return {
        updated: false,
        weights: input.current,
        reason: `sample ${input.closedTrades.length} < ${MIN_WEIGHT_UPDATE_SAMPLE}; refusing to mutate weights after sparse results, single losses, or one news print`,
      };
    }
    return {
      updated: false,
      weights: input.current,
      reason: "sample is large enough to consider an update, but no automatic optimizer is applied — weights change only via an explicit, validated study",
    };
  }
}
