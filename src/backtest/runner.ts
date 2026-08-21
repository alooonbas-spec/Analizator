import type { UniversalAnalysisPipeline } from "../engines/pipeline.js";
import type { AnalysisReport } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import type { BacktestResult } from "../interfaces/execution.js";
import { decisionMix } from "./replay.js";

/**
 * Walks caller-supplied snapshots in order. Each bar/snapshot must already
 * exist; this runner does not build prices, news, or probabilities.
 */
export class SnapshotWalkForward {
  constructor(private readonly pipeline: UniversalAnalysisPipeline) {}

  run(snapshots: readonly MarketSnapshot[]): BacktestResult {
    const reports: AnalysisReport[] = [];
    const notes = [
      "walk-forward consumed only the snapshots provided by the caller",
      "no OHLC, news, or probability series were synthesized",
      "the decision mix is a description of engine output, not a proof of edge",
    ];
    for (const snapshot of snapshots) {
      reports.push(this.pipeline.analyze(snapshot));
    }
    return { reports, notes, mix: decisionMix(reports) };
  }
}
