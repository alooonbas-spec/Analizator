import {
  BREAKOUT_MIN_BARS_BEYOND,
  BREAKOUT_RANGE_ATR_MULTIPLE,
  BREAKOUT_VOLUME_MULTIPLE,
} from "../constants.js";
import { BreakoutClass } from "../types/enums.js";
import type { BreakoutAssessment, StructureSnapshot } from "../types/analysis.js";
import type { Candle } from "../types/market.js";
import { atr, last, mean } from "../util/math.js";

export class BreakoutEngine {
  classify(candles: readonly Candle[], structure: StructureSnapshot | undefined): BreakoutAssessment {
    if (!structure || candles.length < 10) {
      return { classification: BreakoutClass.NO_BREAKOUT, confidence: 0, reasons: ["insufficient structure"] };
    }
    const level = last(structure.resistance) ?? structure.range?.high;
    const support = last(structure.support) ?? structure.range?.low;
    if (level === undefined && support === undefined) {
      return { classification: BreakoutClass.NO_BREAKOUT, confidence: 0, reasons: ["no level"] };
    }
    const atrValue = atr(candles);
    const lastBar = last(candles);
    if (!lastBar || atrValue === undefined) {
      return { classification: BreakoutClass.NO_BREAKOUT, confidence: 0, reasons: ["ATR or last bar missing"] };
    }
    const volumes = candles.map((c) => c.volume).filter((v): v is number => v !== undefined);
    const avgVol = volumes.length >= 5 ? mean(volumes.slice(-20)) : undefined;

    const up = level !== undefined ? this.side(candles, level, "above", atrValue, avgVol) : undefined;
    const down = support !== undefined ? this.side(candles, support, "below", atrValue, avgVol) : undefined;
    const best = [up, down].filter((x): x is NonNullable<typeof x> => x !== undefined).sort((a, b) => b.confidence - a.confidence)[0];
    return best ?? { classification: BreakoutClass.NO_BREAKOUT, confidence: 20, reasons: ["price has not closed beyond a level with confirmation"] };
  }

  private side(
    candles: readonly Candle[],
    level: number,
    direction: "above" | "below",
    atrValue: number,
    avgVol: number | undefined,
  ): BreakoutAssessment {
    const lastBars = candles.slice(-6);
    const beyond = lastBars.filter((c) => (direction === "above" ? c.close > level : c.close < level));
    const lastBar = last(candles);
    const reasons: string[] = [`level=${level}`, `direction=${direction}`];
    if (!lastBar) {
      return { classification: BreakoutClass.NO_BREAKOUT, level, confidence: 0, reasons: ["no last bar"] };
    }
    const poke = direction === "above" ? lastBar.high > level && lastBar.close <= level : lastBar.low < level && lastBar.close >= level;
    if (poke && beyond.length === 0) {
      reasons.push("wick beyond level without a confirming close — not a breakout");
      return { classification: BreakoutClass.FALSE_BREAKOUT, level, confidence: 55, reasons };
    }
    if (beyond.length === 0) {
      return { classification: BreakoutClass.NO_BREAKOUT, level, confidence: 25, reasons: ["no close beyond level"] };
    }
    if (beyond.length < BREAKOUT_MIN_BARS_BEYOND) {
      reasons.push(`only ${beyond.length} close(s) beyond level; need ${BREAKOUT_MIN_BARS_BEYOND}`);
      return { classification: BreakoutClass.NO_BREAKOUT, level, confidence: 35, reasons };
    }
    const rangeOk = lastBar.high - lastBar.low >= atrValue * BREAKOUT_RANGE_ATR_MULTIPLE;
    const volOk = avgVol === undefined || lastBar.volume === undefined ? undefined : lastBar.volume >= avgVol * BREAKOUT_VOLUME_MULTIPLE;
    if (volOk === undefined) {
      reasons.push("volume unavailable — not invented; breakout confidence reduced");
    }
    const follow = candles.slice(-2).every((c) => (direction === "above" ? c.close > level : c.close < level));
    const retest = candles.slice(-4, -1).some((c) => Math.abs(c.low - level) <= atrValue * 0.2 || Math.abs(c.high - level) <= atrValue * 0.2);
    const failed = beyond.length >= 2 && (direction === "above" ? lastBar.close < level : lastBar.close > level);
    if (failed) {
      reasons.push("prior closes beyond the level were reclaimed — failed breakout");
      return { classification: BreakoutClass.FAILED_BREAKOUT, level, confidence: 60, reasons };
    }
    if (retest && follow && rangeOk) {
      reasons.push("close beyond level, range expansion, and retest hold");
      return { classification: BreakoutClass.BREAKOUT_RETEST, level, confidence: volOk === false ? 55 : 75, reasons };
    }
    if (follow && rangeOk && volOk !== false) {
      reasons.push("multiple closes, range expansion, follow-through");
      return { classification: BreakoutClass.TRUE_BREAKOUT, level, confidence: volOk === undefined ? 55 : 70, reasons };
    }
    reasons.push("cross of level without confirmation stack (close + time + expansion)");
    return { classification: BreakoutClass.NO_BREAKOUT, level, confidence: 40, reasons };
  }
}
