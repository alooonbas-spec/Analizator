import { MIN_STRUCTURE_CANDLES } from "../constants.js";
import type { AnalysisReport } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import type { UniversalAnalysisPipeline } from "../engines/pipeline.js";
import { ScenarioMonitor, type ScenarioRecheck } from "../monitor/recheck.js";
import { sliceSnapshotAsOf } from "./asof.js";

export interface DecisionMix {
  LONG: number;
  SHORT: number;
  NO_TRADE: number;
}

export interface ReplayOptions {
  timeframe?: string;
  minBars?: number;
  step?: number;
  limit?: number;
}

export interface ReplayResult {
  symbol: string;
  timeframe: string;
  reports: AnalysisReport[];
  rechecks: ScenarioRecheck[];
  mix: DecisionMix;
  notes: string[];
}

/**
 * Replays a snapshot along an already-supplied candle series.
 * Each step uses only bars closed at that time. No OHLC is synthesized.
 */
export class CandleReplay {
  constructor(
    private readonly pipeline: UniversalAnalysisPipeline,
    private readonly monitor = new ScenarioMonitor(),
  ) {}

  run(snapshot: MarketSnapshot, options: ReplayOptions = {}): ReplayResult {
    const timeframe = options.timeframe ?? "D1";
    const minBars = options.minBars ?? MIN_STRUCTURE_CANDLES;
    const step = options.step ?? 10;
    const limit = options.limit ?? 6;
    const series = snapshot.candles[timeframe] ?? [];
    const indices: number[] = [];
    for (let i = minBars - 1; i < series.length; i += step) {
      indices.push(i);
    }
    const chosen = indices.slice(-limit);
    const reports: AnalysisReport[] = [];
    const rechecks: ScenarioRecheck[] = [];
    let previous: AnalysisReport | undefined;
    for (const index of chosen) {
      const bar = series[index];
      if (!bar) {
        continue;
      }
      const sliced = sliceSnapshotAsOf(snapshot, bar.closeTime, timeframe);
      const report = this.pipeline.analyze(sliced, { asOf: bar.closeTime });
      if (previous) {
        rechecks.push(this.monitor.recheck(previous, sliced, report));
      }
      reports.push(report);
      previous = report;
    }
    return {
      symbol: snapshot.instrument.symbol,
      timeframe,
      reports,
      rechecks,
      mix: decisionMix(reports),
      notes: [
        `replay used ${reports.length} closed ${timeframe} bars already present on the snapshot`,
        "quote at each step is that bar's close — the terminal snapshot price was not reused",
        "prints dated after the bar were dropped (look-ahead guard)",
        "this mix describes engine output on the supplied path; it is not a proof of edge",
      ],
    };
  }
}

export function decisionMix(reports: readonly AnalysisReport[]): DecisionMix {
  const mix: DecisionMix = { LONG: 0, SHORT: 0, NO_TRADE: 0 };
  for (const report of reports) {
    mix[report.decision] += 1;
  }
  return mix;
}

export function formatReplay(result: ReplayResult): string {
  const header = pad("ASOF", 22) + pad("PRICE", 12) + pad("DECISION", 12) + pad("STANCE", 14) + "CONF";
  const lines = result.reports.map((report) => {
    return (
      pad(report.asOf.toISOString(), 22) +
      pad(String(Number(report.currentPrice.toFixed(6))), 12) +
      pad(report.decision, 12) +
      pad(report.stance, 14) +
      report.confidence.toFixed(0)
    );
  });
  return [
    `REPLAY ${result.symbol} ${result.timeframe} (${result.reports.length} points)`,
    header,
    ...lines,
    `MIX LONG=${result.mix.LONG} SHORT=${result.mix.SHORT} NO_TRADE=${result.mix.NO_TRADE}`,
    ...result.notes.map((note) => `  ${note}`),
  ].join("\n");
}

function pad(value: string, width: number): string {
  return value.length >= width ? `${value.slice(0, width - 1)} ` : value.padEnd(width);
}
