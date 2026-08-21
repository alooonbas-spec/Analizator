import { TradeDecision } from "../types/enums.js";
import type { AnalysisReport } from "../types/analysis.js";

export interface ComparisonLeg {
  symbol: string;
  assetClass: AnalysisReport["assetClass"];
  decision: AnalysisReport["decision"];
  stance: AnalysisReport["stance"];
  regime: AnalysisReport["marketRegime"];
  confidence: number;
  net: number;
}

export interface InstrumentComparison {
  left: ComparisonLeg;
  right: ComparisonLeg;
  higherAgreement: string;
  notes: string[];
}

/**
 * Places two already-computed reports side by side.
 * Higher agreement is review order, not a pair-trade or relative-value signal.
 * No correlation between the legs is inferred.
 */
export class InstrumentComparer {
  compare(left: AnalysisReport, right: AnalysisReport): InstrumentComparison {
    const a = toLeg(left);
    const b = toLeg(right);
    const higherAgreement = agreementLeader(a, b);
    return {
      left: a,
      right: b,
      higherAgreement,
      notes: [
        "Higher agreement is the stronger evidence stack in these two snapshots, not a forecast that it will outperform.",
        "This comparison does not create a pair trade and does not infer correlation between the instruments.",
        left.instrument.symbol === right.instrument.symbol
          ? "Both legs share a symbol — treat as two snapshots of the same market, not a spread."
          : `${left.instrument.symbol} and ${right.instrument.symbol} stay separate theses.`,
      ],
    };
  }
}

export function formatComparison(result: InstrumentComparison): string {
  const line = (leg: ComparisonLeg): string =>
    pad(leg.symbol, 10) +
    pad(leg.assetClass, 12) +
    pad(leg.decision, 12) +
    pad(leg.stance, 14) +
    pad(leg.regime, 16) +
    pad(leg.confidence.toFixed(0), 8) +
    `net=${leg.net.toFixed(1)}`;
  return [
    pad("SYMBOL", 10) + pad("CLASS", 12) + pad("DECISION", 12) + pad("STANCE", 14) + pad("REGIME", 16) + pad("CONF", 8) + "NET",
    line(result.left),
    line(result.right),
    `Higher agreement (review only): ${result.higherAgreement}`,
    ...result.notes.map((note) => `  ${note}`),
  ].join("\n");
}

function toLeg(report: AnalysisReport): ComparisonLeg {
  return {
    symbol: report.instrument.symbol,
    assetClass: report.assetClass,
    decision: report.decision,
    stance: report.stance,
    regime: report.marketRegime,
    confidence: report.confidence,
    net: report.scores.net,
  };
}

function agreementLeader(left: ComparisonLeg, right: ComparisonLeg): string {
  const rank = (leg: ComparisonLeg): number => {
    const actionable = leg.decision === TradeDecision.NO_TRADE ? 0 : 1;
    return actionable * 1_000 + leg.confidence;
  };
  if (rank(left) === rank(right)) {
    return "tied";
  }
  return rank(left) > rank(right) ? left.symbol : right.symbol;
}

function pad(value: string, width: number): string {
  return value.length >= width ? `${value.slice(0, width - 1)} ` : value.padEnd(width);
}
