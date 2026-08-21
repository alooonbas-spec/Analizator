import {
  EQUAL_EXTREME_ATR_FRACTION,
  MIN_STRUCTURE_CANDLES,
  SWING_FRACTAL_RADIUS,
} from "../constants.js";
import { BiasDirection, StructureLabel, SwingKind } from "../types/enums.js";
import type { Extremum, StructureSnapshot, SwingPoint } from "../types/analysis.js";
import type { Candle } from "../types/market.js";
import { atr, last } from "../util/math.js";

export function detectSwings(candles: readonly Candle[], radius = SWING_FRACTAL_RADIUS): SwingPoint[] {
  const swings: SwingPoint[] = [];
  if (candles.length < radius * 2 + 1) {
    return swings;
  }
  for (let i = radius; i < candles.length - radius; i += 1) {
    const bar = candles[i];
    if (!bar) {
      continue;
    }
    let isHigh = true;
    let isLow = true;
    for (let j = i - radius; j <= i + radius; j += 1) {
      if (j === i) {
        continue;
      }
      const neighbor = candles[j];
      if (!neighbor) {
        continue;
      }
      if (neighbor.high >= bar.high) {
        isHigh = false;
      }
      if (neighbor.low <= bar.low) {
        isLow = false;
      }
    }
    if (isHigh) {
      swings.push({
        kind: SwingKind.HIGH,
        price: bar.high,
        time: bar.closeTime,
        timeframe: bar.timeframe,
        index: i,
        strength: radius,
        volume: bar.volume,
      });
    }
    if (isLow) {
      swings.push({
        kind: SwingKind.LOW,
        price: bar.low,
        time: bar.closeTime,
        timeframe: bar.timeframe,
        index: i,
        strength: radius,
        volume: bar.volume,
      });
    }
  }
  return swings;
}

export function labelStructure(swings: readonly SwingPoint[], atrValue: number | undefined): StructureLabel[] {
  const labels: StructureLabel[] = [];
  const highs = swings.filter((s) => s.kind === SwingKind.HIGH);
  const lows = swings.filter((s) => s.kind === SwingKind.LOW);
  const equalTol = (atrValue ?? 0) * EQUAL_EXTREME_ATR_FRACTION;
  for (let i = 1; i < highs.length; i += 1) {
    const prev = highs[i - 1];
    const curr = highs[i];
    if (!prev || !curr) {
      continue;
    }
    if (equalTol > 0 && Math.abs(curr.price - prev.price) <= equalTol) {
      labels.push(StructureLabel.EQUAL_HIGH);
    } else if (curr.price > prev.price) {
      labels.push(StructureLabel.HIGHER_HIGH);
    } else {
      labels.push(StructureLabel.LOWER_HIGH);
    }
  }
  for (let i = 1; i < lows.length; i += 1) {
    const prev = lows[i - 1];
    const curr = lows[i];
    if (!prev || !curr) {
      continue;
    }
    if (equalTol > 0 && Math.abs(curr.price - prev.price) <= equalTol) {
      labels.push(StructureLabel.EQUAL_LOW);
    } else if (curr.price > prev.price) {
      labels.push(StructureLabel.HIGHER_LOW);
    } else {
      labels.push(StructureLabel.LOWER_LOW);
    }
  }
  return labels;
}

export function structureBias(labels: readonly StructureLabel[]): BiasDirection {
  const hh = labels.filter((l) => l === StructureLabel.HIGHER_HIGH).length;
  const hl = labels.filter((l) => l === StructureLabel.HIGHER_LOW).length;
  const lh = labels.filter((l) => l === StructureLabel.LOWER_HIGH).length;
  const ll = labels.filter((l) => l === StructureLabel.LOWER_LOW).length;
  const bull = hh + hl;
  const bear = lh + ll;
  if (bull >= 2 && bull > bear + 1) {
    return BiasDirection.POSITIVE;
  }
  if (bear >= 2 && bear > bull + 1) {
    return BiasDirection.NEGATIVE;
  }
  if (bull === 0 && bear === 0) {
    return BiasDirection.NEUTRAL;
  }
  return BiasDirection.MIXED;
}

export class MarketStructureEngine {
  analyze(timeframe: string, candles: readonly Candle[]): StructureSnapshot | undefined {
    if (candles.length < MIN_STRUCTURE_CANDLES) {
      return undefined;
    }
    const atrValue = atr(candles);
    const swings = detectSwings(candles);
    const labels = labelStructure(swings, atrValue);
    const highs = swings.filter((s) => s.kind === SwingKind.HIGH).map((s) => s.price);
    const lows = swings.filter((s) => s.kind === SwingKind.LOW).map((s) => s.price);
    const lastHighs = highs.slice(-4);
    const lastLows = lows.slice(-4);
    const resistance = uniqueSorted(lastHighs);
    const support = uniqueSorted(lastLows);
    const range =
      lastLows.length > 0 && lastHighs.length > 0
        ? { low: Math.min(...lastLows), high: Math.max(...lastHighs) }
        : undefined;
    return {
      timeframe,
      swings,
      labels,
      support,
      resistance,
      range,
      trendAligned: structureBias(labels),
      lastSwingHigh: last(swings.filter((s) => s.kind === SwingKind.HIGH)),
      lastSwingLow: last(swings.filter((s) => s.kind === SwingKind.LOW)),
    };
  }
}

export class ExtremumEngine {
  detect(timeframe: string, candles: readonly Candle[], asOf: Date): Extremum[] {
    if (candles.length < MIN_STRUCTURE_CANDLES) {
      return [];
    }
    const atrValue = atr(candles) ?? 0;
    const swings = detectSwings(candles);
    const lastClose = last(candles)?.close ?? 0;
    const extremes: Extremum[] = swings.map((swing) => {
      const touches = candles.filter((c) => Math.abs(c.high - swing.price) <= atrValue * EQUAL_EXTREME_ATR_FRACTION || Math.abs(c.low - swing.price) <= atrValue * EQUAL_EXTREME_ATR_FRACTION).length;
      const broken =
        swing.kind === SwingKind.HIGH ? lastClose > swing.price + atrValue * 0.1 : lastClose < swing.price - atrValue * 0.1;
      const after = candles.filter((c) => c.closeTime > swing.time);
      const retested = after.some((c) => Math.abs(c.low - swing.price) <= atrValue * EQUAL_EXTREME_ATR_FRACTION || Math.abs(c.high - swing.price) <= atrValue * EQUAL_EXTREME_ATR_FRACTION);
      return {
        price: swing.price,
        time: swing.time,
        timeframe,
        strength: swing.strength * 20,
        ageMs: Math.max(0, asOf.getTime() - swing.time.getTime()),
        touches,
        volume: swing.volume,
        liquidityScore: Math.min(100, touches * 15 + (swing.volume ? 20 : 0)),
        broken,
        retested,
        label: swing.kind === SwingKind.HIGH ? "local" : "local",
      };
    });
    const highs = extremes.filter((e) => swings.find((s) => s.price === e.price && s.kind === SwingKind.HIGH));
    const lows = extremes.filter((e) => swings.find((s) => s.price === e.price && s.kind === SwingKind.LOW));
    markEquals(highs, atrValue, "equal_high");
    markEquals(lows, atrValue, "equal_low");
    const daily = candles.reduce((acc, c) => (acc === undefined || c.high > acc.high ? c : acc), candles[0]);
    const dailyLow = candles.reduce((acc, c) => (acc === undefined || c.low < acc.low ? c : acc), candles[0]);
    if (daily) {
      extremes.push(sessionExtreme(daily.high, daily.closeTime, timeframe, asOf, "daily"));
    }
    if (dailyLow) {
      extremes.push(sessionExtreme(dailyLow.low, dailyLow.closeTime, timeframe, asOf, "daily"));
    }
    return extremes;
  }
}

function sessionExtreme(
  price: number,
  time: Date,
  timeframe: string,
  asOf: Date,
  label: Extremum["label"],
): Extremum {
  return {
    price,
    time,
    timeframe,
    strength: 70,
    ageMs: Math.max(0, asOf.getTime() - time.getTime()),
    touches: 1,
    liquidityScore: 60,
    broken: false,
    retested: false,
    label,
  };
}

function markEquals(items: Extremum[], atrValue: number, label: Extremum["label"]): void {
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i];
      const b = items[j];
      if (!a || !b) {
        continue;
      }
      if (Math.abs(a.price - b.price) <= atrValue * EQUAL_EXTREME_ATR_FRACTION) {
        a.label = label;
        b.label = label;
      }
    }
  }
}

function uniqueSorted(values: number[]): number[] {
  return [...new Set(values.map((v) => Number(v.toPrecision(8))))].sort((a, b) => a - b);
}
