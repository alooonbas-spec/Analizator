import { MarketRegime, VolatilityBucket } from "../types/enums.js";
import type { BreakoutAssessment, StructureSnapshot, VolatilitySnapshot } from "../types/analysis.js";
import { BreakoutClass } from "../types/enums.js";

export class MarketRegimeEngine {
  classify(input: {
    higher: StructureSnapshot | undefined;
    middle: StructureSnapshot | undefined;
    volatility: VolatilitySnapshot;
    breakout: BreakoutAssessment;
    eventRisk: number;
  }): MarketRegime {
    if (input.eventRisk >= 80) {
      return MarketRegime.EVENT_DRIVEN;
    }
    if (!input.higher) {
      return MarketRegime.UNCERTAIN;
    }
    if (input.breakout.classification === BreakoutClass.TRUE_BREAKOUT || input.breakout.classification === BreakoutClass.BREAKOUT_RETEST) {
      return input.higher.trendAligned === "NEGATIVE" ? MarketRegime.BREAKDOWN : MarketRegime.BREAKOUT;
    }
    if (input.volatility.bucket === VolatilityBucket.EXTREME) {
      return MarketRegime.HIGH_VOLATILITY;
    }
    if (input.volatility.bucket === VolatilityBucket.LOW && input.higher.trendAligned === "NEUTRAL") {
      return MarketRegime.LOW_VOLATILITY;
    }
    const labels = input.higher.labels;
    const hh = labels.includes("HIGHER_HIGH") && labels.includes("HIGHER_LOW");
    const ll = labels.includes("LOWER_HIGH") && labels.includes("LOWER_LOW");
    if (hh && !ll) {
      return MarketRegime.TREND_UP;
    }
    if (ll && !hh) {
      return MarketRegime.TREND_DOWN;
    }
    if (input.higher.range && input.volatility.bucket === VolatilityBucket.LOW) {
      const span = input.higher.range.high - input.higher.range.low;
      const lastHighsEqual = labels.filter((l) => l === "EQUAL_HIGH").length >= 1;
      const lastLowsEqual = labels.filter((l) => l === "EQUAL_LOW").length >= 1;
      if (lastLowsEqual && span > 0) {
        return MarketRegime.ACCUMULATION;
      }
      if (lastHighsEqual && span > 0) {
        return MarketRegime.DISTRIBUTION;
      }
      return MarketRegime.RANGE;
    }
    if (input.higher.trendAligned === "MIXED" || (input.middle && input.middle.trendAligned !== input.higher.trendAligned)) {
      return MarketRegime.TRANSITION;
    }
    if (input.higher.trendAligned === "NEUTRAL") {
      return MarketRegime.RANGE;
    }
    return MarketRegime.UNCERTAIN;
  }
}
