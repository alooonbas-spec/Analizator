import { TradeDecision } from "../types/enums.js";
import type { AnalysisReport } from "../types/analysis.js";
import type { Candle } from "../types/market.js";

export interface PaperScenario {
  asOf: Date;
  decision: TradeDecision;
  stop?: number;
  targets: number[];
  symbol: string;
}

export interface ReplayPaperTrade {
  symbol: string;
  direction: "LONG" | "SHORT";
  entryTime: Date;
  entryPrice: number;
  exitTime?: Date;
  exitPrice?: number;
  r?: number;
  status: "CLOSED" | "OPEN" | "SKIPPED";
  reason: string;
}

export interface ReplayPaperResult {
  trades: ReplayPaperTrade[];
  notes: string[];
}

/**
 * Paper-fills replay decisions using only later supplied OHLC.
 * Fills are open/high/low/close of existing bars — never a synthesized mid,
 * and never the computed stop/target unless that price printed on the bar
 * (we still exit on the printed extreme that pierced the level).
 */
export class ReplayPaperTrader {
  simulate(input: { series: readonly Candle[]; reports: readonly AnalysisReport[] }): ReplayPaperResult {
    return this.run(
      input.series,
      input.reports.map((report) => ({
        asOf: report.asOf,
        decision: report.decision,
        stop: report.stop,
        targets: report.targets,
        symbol: report.instrument.symbol,
      })),
    );
  }

  run(series: readonly Candle[], scenarios: readonly PaperScenario[]): ReplayPaperResult {
    const notes = [
      "fills use only later supplied OHLC; no mid or last-trade was invented",
      "if stop and target print on the same bar, the stop is assumed first (conservative)",
      "paper R is not a live expectancy and is not a proof of edge",
    ];
    const trades = scenarios.map((scenario) => this.one(series, scenario));
    return { trades, notes };
  }

  private one(series: readonly Candle[], scenario: PaperScenario): ReplayPaperTrade {
    const symbol = scenario.symbol;
    if (scenario.decision === TradeDecision.NO_TRADE) {
      return { symbol, direction: "LONG", entryTime: scenario.asOf, entryPrice: 0, status: "SKIPPED", reason: "NO_TRADE — no fill invented" };
    }
    if (scenario.stop === undefined) {
      return {
        symbol,
        direction: scenario.decision,
        entryTime: scenario.asOf,
        entryPrice: 0,
        status: "SKIPPED",
        reason: "no stop on the scenario — fill not invented",
      };
    }
    const i = series.findIndex((c) => c.closeTime.getTime() === scenario.asOf.getTime());
    const next = i >= 0 ? series[i + 1] : undefined;
    if (!next) {
      return {
        symbol,
        direction: scenario.decision,
        entryTime: scenario.asOf,
        entryPrice: 0,
        status: "SKIPPED",
        reason: "no subsequent bar supplied — fill not invented",
      };
    }
    const long = scenario.decision === TradeDecision.LONG;
    const entry = next.open;
    const stop = scenario.stop;
    const target = scenario.targets[0];
    const risk = Math.abs(entry - stop);
    for (let j = i + 1; j < series.length; j += 1) {
      const bar = series[j];
      if (!bar) {
        continue;
      }
      const stopHit = long ? bar.low <= stop : bar.high >= stop;
      const targetHit = target !== undefined && (long ? bar.high >= target : bar.low <= target);
      if (stopHit && targetHit) {
        const exit = long ? bar.low : bar.high;
        return closed(symbol, long, next.openTime, entry, bar.closeTime, exit, risk, "stop assumed first (both levels printed on the same bar)");
      }
      if (stopHit) {
        const gapped = long ? bar.open <= stop : bar.open >= stop;
        const exit = gapped ? bar.open : long ? bar.low : bar.high;
        return closed(symbol, long, next.openTime, entry, bar.closeTime, exit, risk, gapped ? "gapped through stop — exit at supplied open" : "stop pierced — exit at supplied extreme");
      }
      if (targetHit) {
        return closed(symbol, long, next.openTime, entry, bar.closeTime, bar.close, risk, "target pierced — exit at supplied close, not an assumed high/low fill");
      }
    }
    return {
      symbol,
      direction: scenario.decision,
      entryTime: next.openTime,
      entryPrice: entry,
      status: "OPEN",
      reason: "position still open at the end of the supplied series — exit not invented",
    };
  }
}

function closed(
  symbol: string,
  long: boolean,
  entryTime: Date,
  entry: number,
  exitTime: Date,
  exit: number,
  risk: number,
  reason: string,
): ReplayPaperTrade {
  const r = risk > 0 ? (long ? exit - entry : entry - exit) / risk : undefined;
  return {
    symbol,
    direction: long ? "LONG" : "SHORT",
    entryTime,
    entryPrice: entry,
    exitTime,
    exitPrice: exit,
    r,
    status: "CLOSED",
    reason,
  };
}

export function formatPaperReplay(result: ReplayPaperResult): string {
  const lines = result.trades.map((trade) => {
    const px = trade.status === "SKIPPED" ? "-" : String(Number(trade.entryPrice.toFixed(6)));
    const exit = trade.exitPrice === undefined ? "-" : String(Number(trade.exitPrice.toFixed(6)));
    const r = trade.r === undefined ? "-" : trade.r.toFixed(2);
    return `${trade.status.padEnd(8)}${trade.direction.padEnd(8)}${px.padEnd(12)}${exit.padEnd(12)}R=${r}  ${trade.reason}`;
  });
  return ["PAPER (supplied OHLC only)", ...lines, ...result.notes.map((note) => `  ${note}`)].join("\n");
}
