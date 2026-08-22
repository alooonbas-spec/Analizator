import {
  CORRELATION_CURRENT_WINDOW,
  CORRELATION_HISTORICAL_WINDOW,
  CORRELATION_STABLE_ABS,
} from "../constants.js";
import type { EngineScore } from "../types/analysis.js";
import type { IntermarketSeries, MarketSnapshot } from "../types/market.js";
import { TimeHorizon } from "../types/enums.js";
import { pearson } from "../util/math.js";
import { assessment, scoreFromAssessments } from "./scoring.js";

export class IntermarketEngine {
  evaluate(snapshot: MarketSnapshot, relevant: readonly string[]): EngineScore {
    if (snapshot.intermarket.length === 0) {
      return scoreFromAssessments("intermarket", [], ["intermarket series"]);
    }
    const assessments = [];
    const missing: string[] = [];
    for (const series of snapshot.intermarket) {
      if (relevant.length > 0) {
        const hit = relevant.some(
          (r) =>
            series.name.toLowerCase().includes(r.toLowerCase()) ||
            series.peer.toLowerCase().includes(r.toLowerCase()) ||
            r.toLowerCase().includes(series.peer.toLowerCase()),
        );
        if (!hit) {
          continue;
        }
      }
      const computed = this.measure(series);
      if (computed.current === undefined) {
        missing.push(`${series.name} vs ${series.peer} correlation`);
        continue;
      }
      const stable = Math.abs(computed.current) >= CORRELATION_STABLE_ABS && (computed.stability ?? 0) >= 0.4;
      assessments.push(
        assessment({
          name: `${series.name} ↔ ${series.peer}`,
          signed: 0,
          importance: stable ? 70 : 40,
          confidence: (computed.stability ?? 0.3) * 100,
          timeHorizon: TimeHorizon.SHORT,
          source: series.source,
          timestamp: series.source.timestamp,
          notes: [
            `currentCorrelation=${computed.current.toFixed(3)}`,
            `historicalCorrelation=${computed.historical?.toFixed(3) ?? "n/a"}`,
            `regime=${computed.regime}`,
            `timeframe=${series.timeframe}`,
            `stability=${(computed.stability ?? 0).toFixed(2)}`,
            "correlation is not treated as causation or as a buy/sell direction",
          ],
        }),
      );
    }
    return scoreFromAssessments("intermarket", assessments, missing);
  }

  private measure(series: IntermarketSeries): {
    current?: number;
    historical?: number;
    regime: string;
    stability?: number;
  } {
    let current = series.currentCorrelation;
    let historical = series.historicalCorrelation;
    if (series.returnsA && series.returnsB) {
      current = pearson(series.returnsA.slice(-CORRELATION_CURRENT_WINDOW), series.returnsB.slice(-CORRELATION_CURRENT_WINDOW)) ?? current;
      historical =
        pearson(series.returnsA.slice(-CORRELATION_HISTORICAL_WINDOW), series.returnsB.slice(-CORRELATION_HISTORICAL_WINDOW)) ??
        historical;
    }
    const stability =
      series.stability ??
      (current !== undefined && historical !== undefined ? 1 - Math.min(1, Math.abs(current - historical)) : undefined);
    const regime =
      series.regime ??
      (current === undefined
        ? "UNKNOWN"
        : Math.abs(current) < CORRELATION_STABLE_ABS
          ? "UNSTABLE"
          : current > 0
            ? "POSITIVE"
            : "NEGATIVE");
    return { current, historical, regime, stability };
  }
}
