import { MIN_STRUCTURE_CANDLES } from "../constants.js";
import type { EngineScore } from "../types/analysis.js";
import type { Candle } from "../types/market.js";
import { TimeHorizon } from "../types/enums.js";
import { atr, clamp, closes, last, slope } from "../util/math.js";
import { assessment, emptyScore, scoreFromAssessments } from "./scoring.js";

export class MomentumEngine {
  evaluate(candles: readonly Candle[]): EngineScore {
    if (candles.length < MIN_STRUCTURE_CANDLES) {
      return emptyScore("momentum", ["momentum candles"]);
    }
    const window = candles.slice(-20);
    const prices = closes(window);
    const start = prices[0];
    const end = last(prices);
    const atrValue = atr(candles);
    if (start === undefined || end === undefined || start <= 0) {
      return emptyScore("momentum", ["price window"]);
    }
    const netReturn = (end - start) / start;
    const rawSlope = slope(prices) ?? 0;
    const slopeInAtr = atrValue && atrValue > 0 ? rawSlope / atrValue : netReturn;
    const signed = clamp(slopeInAtr, -1, 1);
    const source = last(candles)?.source;
    if (!source) {
      return emptyScore("momentum", ["candle source"]);
    }
    return scoreFromAssessments(
      "momentum",
      [
        assessment({
          name: "price momentum",
          signed,
          importance: 60,
          confidence: 55,
          timeHorizon: TimeHorizon.SHORT,
          source,
          timestamp: source.timestamp,
          notes: [
            `windowReturn=${netReturn.toFixed(4)}`,
            `slopePerBar=${rawSlope.toFixed(6)}`,
            atrValue === undefined ? "ATR missing — slope not normalized" : `slope/ATR=${slopeInAtr.toFixed(3)}`,
            "momentum is a description of recent path, not a forecast",
          ],
        }),
      ],
      atrValue === undefined ? ["ATR"] : [],
    );
  }
}
