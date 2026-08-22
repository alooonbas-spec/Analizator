import type { UniversalAnalysisPipeline } from "../engines/pipeline.js";
import type { AnalysisOptions, AnalysisReport } from "../types/index.js";
import type { MarketSnapshot } from "../types/market.js";
import { TradeDecision } from "../types/enums.js";

export interface UniverseRow {
  symbol: string;
  assetClass: AnalysisReport["assetClass"];
  decision: AnalysisReport["decision"];
  stance: AnalysisReport["stance"];
  regime: AnalysisReport["marketRegime"];
  confidence: number;
  riskReward?: number;
  noTrade: string[];
}

/**
 * Runs the same decision engine across a caller-supplied universe.
 * Sort order is for review (actionable first, then confidence), not a
 * ranking of expected profit.
 */
export class UniverseScanner {
  constructor(private readonly pipeline: UniversalAnalysisPipeline) {}

  scan(snapshots: readonly MarketSnapshot[], options: AnalysisOptions = {}): UniverseRow[] {
    const rows = snapshots.map((snapshot) => {
      const report = this.pipeline.analyze(snapshot, options);
      return toRow(report);
    });
    return rows.sort(compareRows);
  }
}

export function toRow(report: AnalysisReport): UniverseRow {
  return {
    symbol: report.instrument.symbol,
    assetClass: report.assetClass,
    decision: report.decision,
    stance: report.stance,
    regime: report.marketRegime,
    confidence: report.confidence,
    riskReward: report.riskReward,
    noTrade: report.noTradeConditions.map((r) => r.code),
  };
}

export function formatUniverseTable(rows: readonly UniverseRow[]): string {
  const header = pad("SYMBOL", 10) + pad("CLASS", 12) + pad("DECISION", 12) + pad("STANCE", 14) + pad("REGIME", 16) + pad("CONF", 8) + "NO-TRADE";
  const lines = rows.map((row) => {
    return (
      pad(row.symbol, 10) +
      pad(row.assetClass, 12) +
      pad(row.decision, 12) +
      pad(row.stance, 14) +
      pad(row.regime, 16) +
      pad(row.confidence.toFixed(0), 8) +
      (row.noTrade.join(",") || "none")
    );
  });
  return [
    header,
    "-".repeat(header.length),
    ...lines,
    "",
    "Review order only: LONG/SHORT before NO_TRADE, then confidence. Not a forecast ranking.",
  ].join("\n");
}

function compareRows(a: UniverseRow, b: UniverseRow): number {
  const rank = (d: UniverseRow["decision"]): number => (d === TradeDecision.NO_TRADE ? 1 : 0);
  const byDecision = rank(a.decision) - rank(b.decision);
  if (byDecision !== 0) {
    return byDecision;
  }
  return b.confidence - a.confidence;
}

function pad(value: string, width: number): string {
  return value.length >= width ? `${value.slice(0, width - 1)} ` : value.padEnd(width);
}
