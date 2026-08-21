import {
  ATR_PERIOD,
  VOL_PERCENTILE_HIGH,
  VOL_PERCENTILE_LOW,
  VOL_PERCENTILE_NORMAL,
  VOLATILITY_PERCENTILE_WINDOW,
} from "../constants.js";
import { VolatilityBucket } from "../types/enums.js";
import type { VolatilitySnapshot } from "../types/analysis.js";
import type { Candle } from "../types/market.js";
import { atr, closes, logReturns, percentileRank, periodsPerYearFromMs, realizedVolatility, trueRange } from "../util/math.js";

export class VolatilityEngine {
  evaluate(candles: readonly Candle[], barMs: number, implied?: number): VolatilitySnapshot {
    const missing: string[] = [];
    const atrValue = atr(candles, ATR_PERIOD);
    if (atrValue === undefined) {
      missing.push("ATR");
    }
    const returns = logReturns(closes(candles));
    const realized = realizedVolatility(returns, periodsPerYearFromMs(barMs));
    if (realized === undefined) {
      missing.push("realized volatility");
    }
    const ranges: number[] = [];
    for (let i = 1; i < candles.length; i += 1) {
      const curr = candles[i];
      const prev = candles[i - 1];
      if (curr && prev) {
        ranges.push(trueRange(curr, prev));
      }
    }
    const window = ranges.slice(-VOLATILITY_PERCENTILE_WINDOW);
    const currentRange = window[window.length - 1];
    const percentile = currentRange === undefined ? undefined : percentileRank(currentRange, window);
    const prior = window.slice(0, -1);
    const priorMean = prior.length === 0 ? undefined : prior.reduce((s, v) => s + v, 0) / prior.length;
    const expansion = currentRange !== undefined && priorMean ? currentRange / priorMean : undefined;
    if (implied === undefined) {
      missing.push("implied volatility");
    }
    return {
      atr: atrValue,
      realized,
      implied,
      rangeExpansion: expansion,
      percentile,
      bucket: bucket(percentile),
      missing,
    };
  }
}

function bucket(percentile: number | undefined): VolatilityBucket {
  if (percentile === undefined) {
    return VolatilityBucket.NORMAL;
  }
  if (percentile < VOL_PERCENTILE_LOW) {
    return VolatilityBucket.LOW;
  }
  if (percentile < VOL_PERCENTILE_NORMAL) {
    return VolatilityBucket.NORMAL;
  }
  if (percentile < VOL_PERCENTILE_HIGH) {
    return VolatilityBucket.HIGH;
  }
  return VolatilityBucket.EXTREME;
}
