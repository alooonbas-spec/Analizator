import { BEHAVIORAL_MATCH_FLOOR } from "../constants.js";
import { BehavioralModelId, BiasDirection, BreakoutClass, MarketRegime } from "../types/enums.js";
import type { BehavioralMatch, BreakoutAssessment, StructureSnapshot, VolatilitySnapshot } from "../types/analysis.js";

export class BehavioralEngine {
  classify(input: {
    regime: MarketRegime;
    higher: StructureSnapshot | undefined;
    middle?: StructureSnapshot | undefined;
    lower: StructureSnapshot | undefined;
    breakout: BreakoutAssessment;
    volatility: VolatilitySnapshot;
  }): BehavioralMatch[] {
    const matches: BehavioralMatch[] = [];
    const push = (model: BehavioralModelId, matchScore: number, direction: BiasDirection, notes: string[]): void => {
      if (matchScore >= BEHAVIORAL_MATCH_FLOOR) {
        matches.push({ model, matchScore, direction, notes: [...notes, "pattern match is probabilistic, not a guaranteed path"] });
      }
    };

    const pullbackTf = input.middle ?? input.lower;
    if (input.regime === MarketRegime.TREND_UP && pullbackTf?.trendAligned === BiasDirection.NEGATIVE) {
      push(BehavioralModelId.TREND_PULLBACK_CONTINUATION, 62, BiasDirection.POSITIVE, [
        "higher-timeframe trend up with middle-timeframe pullback; continuation is probabilistic",
      ]);
    }
    if (input.regime === MarketRegime.TREND_DOWN && pullbackTf?.trendAligned === BiasDirection.POSITIVE) {
      push(BehavioralModelId.TREND_PULLBACK_CONTINUATION, 62, BiasDirection.NEGATIVE, [
        "higher-timeframe trend down with middle-timeframe bounce; continuation is probabilistic",
      ]);
    }
    if (
      input.regime === MarketRegime.TREND_UP &&
      input.higher?.trendAligned === BiasDirection.POSITIVE &&
      input.lower?.trendAligned === BiasDirection.POSITIVE
    ) {
      push(BehavioralModelId.TREND_PULLBACK_CONTINUATION, 48, BiasDirection.POSITIVE, [
        "aligned trend stack — still requires trigger and risk gates",
      ]);
    }
    if (
      input.regime === MarketRegime.TREND_DOWN &&
      input.higher?.trendAligned === BiasDirection.NEGATIVE &&
      input.lower?.trendAligned === BiasDirection.NEGATIVE
    ) {
      push(BehavioralModelId.TREND_PULLBACK_CONTINUATION, 48, BiasDirection.NEGATIVE, [
        "aligned downtrend stack — still requires trigger and risk gates",
      ]);
    }
    if (input.breakout.classification === BreakoutClass.BREAKOUT_RETEST) {
      push(BehavioralModelId.BREAKOUT_RETEST_CONTINUATION, 70, BiasDirection.POSITIVE, ["breakout retest classified"]);
    }
    if (input.breakout.classification === BreakoutClass.FAILED_BREAKOUT || input.breakout.classification === BreakoutClass.FALSE_BREAKOUT) {
      push(BehavioralModelId.RANGE_FAILED_BREAKOUT, 66, BiasDirection.MIXED, ["failed/false breakout — mean-reversion candidate, not a signal"]);
      push(BehavioralModelId.LIQUIDITY_SWEEP_REVERSAL, 58, BiasDirection.MIXED, ["wick beyond level then reclaim can be a liquidity sweep"]);
    }
    if (input.regime === MarketRegime.RANGE && input.breakout.classification === BreakoutClass.TRUE_BREAKOUT) {
      push(BehavioralModelId.RANGE_BREAKOUT, 64, BiasDirection.POSITIVE, ["range plus confirmed breakout"]);
    }
    if (input.regime === MarketRegime.ACCUMULATION) {
      push(BehavioralModelId.ACCUMULATION_EXPANSION, 55, BiasDirection.POSITIVE, ["equal lows / compressed range"]);
    }
    if (input.regime === MarketRegime.DISTRIBUTION) {
      push(BehavioralModelId.DISTRIBUTION_BREAKDOWN, 55, BiasDirection.NEGATIVE, ["equal highs / compressed range at highs"]);
    }
    if (input.volatility.bucket === "EXTREME" && input.regime === MarketRegime.TREND_UP) {
      push(BehavioralModelId.TREND_EXHAUSTION_REVERSAL, 50, BiasDirection.MIXED, ["extreme vol into an uptrend can be exhaustion — not a reversal forecast"]);
    }
    if (input.volatility.bucket === "LOW" && (input.regime === MarketRegime.TREND_UP || input.regime === MarketRegime.TREND_DOWN)) {
      push(BehavioralModelId.MOMENTUM_CONSOLIDATION, 52, BiasDirection.NEUTRAL, ["trend with contracted range"]);
    }
    return matches.sort((a, b) => b.matchScore - a.matchScore);
  }
}
