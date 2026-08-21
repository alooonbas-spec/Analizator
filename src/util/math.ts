import { ATR_PERIOD, SCORE_MAX, SCORE_MIN } from "../constants.js";
import type { Candle } from "../types/market.js";

export function clamp(value: number, min = SCORE_MIN, max = SCORE_MAX): number {
  return Math.min(max, Math.max(min, value));
}

export function mean(values: readonly number[]): number | undefined {
  if (values.length === 0) {
    return undefined;
  }
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function stdev(values: readonly number[]): number | undefined {
  const m = mean(values);
  if (m === undefined || values.length < 2) {
    return undefined;
  }
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function trueRange(current: Candle, previous: Candle | undefined): number {
  if (!previous) {
    return current.high - current.low;
  }
  return Math.max(
    current.high - current.low,
    Math.abs(current.high - previous.close),
    Math.abs(current.low - previous.close),
  );
}

export function atr(candles: readonly Candle[], period = ATR_PERIOD): number | undefined {
  if (candles.length < period + 1) {
    return undefined;
  }
  const ranges: number[] = [];
  for (let i = 1; i < candles.length; i += 1) {
    const current = candles[i];
    const previous = candles[i - 1];
    if (!current || !previous) {
      continue;
    }
    ranges.push(trueRange(current, previous));
  }
  if (ranges.length < period) {
    return undefined;
  }
  let value = mean(ranges.slice(0, period));
  if (value === undefined) {
    return undefined;
  }
  for (let i = period; i < ranges.length; i += 1) {
    const range = ranges[i];
    if (range === undefined) {
      continue;
    }
    value = (value * (period - 1) + range) / period;
  }
  return value;
}

export function closes(candles: readonly Candle[]): number[] {
  return candles.map((c) => c.close);
}

export function logReturns(prices: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < prices.length; i += 1) {
    const prev = prices[i - 1];
    const curr = prices[i];
    if (prev === undefined || curr === undefined || prev <= 0 || curr <= 0) {
      continue;
    }
    out.push(Math.log(curr / prev));
  }
  return out;
}

export function realizedVolatility(
  returns: readonly number[],
  periodsPerYear: number,
): number | undefined {
  const s = stdev(returns);
  if (s === undefined) {
    return undefined;
  }
  return s * Math.sqrt(periodsPerYear);
}

export function percentileRank(value: number, sample: readonly number[]): number | undefined {
  if (sample.length === 0) {
    return undefined;
  }
  const sorted = [...sample].sort((a, b) => a - b);
  let below = 0;
  for (const item of sorted) {
    if (item < value) {
      below += 1;
    }
  }
  return (below / sorted.length) * 100;
}

export function pearson(a: readonly number[], b: readonly number[]): number | undefined {
  const n = Math.min(a.length, b.length);
  if (n < 3) {
    return undefined;
  }
  const ax = a.slice(a.length - n);
  const bx = b.slice(b.length - n);
  const ma = mean(ax);
  const mb = mean(bx);
  if (ma === undefined || mb === undefined) {
    return undefined;
  }
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i += 1) {
    const av = ax[i];
    const bv = bx[i];
    if (av === undefined || bv === undefined) {
      continue;
    }
    const xa = av - ma;
    const xb = bv - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  const den = Math.sqrt(da * db);
  if (den === 0) {
    return undefined;
  }
  return num / den;
}

export function last<T>(items: readonly T[]): T | undefined {
  return items.length === 0 ? undefined : items[items.length - 1];
}

export function slope(values: readonly number[]): number | undefined {
  if (values.length < 2) {
    return undefined;
  }
  const n = values.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i += 1) {
    const y = values[i];
    if (y === undefined) {
      continue;
    }
    sumX += i;
    sumY += y;
    sumXY += i * y;
    sumXX += i * i;
  }
  const den = n * sumXX - sumX * sumX;
  if (den === 0) {
    return undefined;
  }
  return (n * sumXY - sumX * sumY) / den;
}

export function directionFromSigned(value: number, deadzone = 0.05): "POSITIVE" | "NEGATIVE" | "NEUTRAL" {
  if (value > deadzone) {
    return "POSITIVE";
  }
  if (value < -deadzone) {
    return "NEGATIVE";
  }
  return "NEUTRAL";
}

export function signedToBullBear(value: number, importance = 100): { bull: number; bear: number; neutral: number } {
  const mag = clamp(Math.abs(value) * importance);
  if (value > 0.05) {
    return { bull: mag, bear: 0, neutral: clamp(100 - mag) };
  }
  if (value < -0.05) {
    return { bull: 0, bear: mag, neutral: clamp(100 - mag) };
  }
  return { bull: 0, bear: 0, neutral: 100 };
}

export function combineScores(
  parts: ReadonlyArray<{ bull: number; bear: number; neutral: number; weight: number }>,
): { bull: number; bear: number; neutral: number; net: number } {
  let bull = 0;
  let bear = 0;
  let neutral = 0;
  let weight = 0;
  for (const part of parts) {
    if (part.weight <= 0) {
      continue;
    }
    bull += part.bull * part.weight;
    bear += part.bear * part.weight;
    neutral += part.neutral * part.weight;
    weight += part.weight;
  }
  if (weight === 0) {
    return { bull: 0, bear: 0, neutral: 100, net: 0 };
  }
  const b = bull / weight;
  const s = bear / weight;
  const n = neutral / weight;
  return { bull: b, bear: s, neutral: n, net: b - s };
}

export function periodsPerYearFromMs(barMs: number): number {
  const yearMs = 365.25 * 24 * 60 * 60 * 1000;
  return yearMs / barMs;
}
