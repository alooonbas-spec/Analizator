import type { AnalysisReport } from "../types/analysis.js";

export function formatDecisionCard(report: AnalysisReport): string {
  const tfLines = Object.entries(report.multiTimeframe)
    .map(([id, snap]) => `${id}: ${snap.trendAligned}`)
    .join("\n");
  return [
    "----------------------------------",
    `INSTRUMENT: ${report.instrument.symbol}`,
    `ASSET CLASS: ${report.assetClass}`,
    `CURRENT PRICE: ${report.currentPrice}`,
    "",
    `STANCE: ${report.stance}`,
    ...sessionLines(report),
    `REGIME: ${report.marketRegime}`,
    `FUNDAMENTAL: ${report.fundamentalBias}`,
    `TECHNICAL: ${report.technicalBias}`,
    `INTERMARKET: ${report.intermarketBias}`,
    `SENTIMENT: ${report.sentiment}`,
    `GEOPOLITICAL RISK: ${report.geopoliticalRisk.toFixed(1)}`,
    `EVENT RISK: ${report.eventRisk.toFixed(1)}`,
    `VOLATILITY: ${report.volatility.bucket}`,
    `LIQUIDITY: ${report.liquidityScore ?? "n/a"}`,
    "",
    "MULTI-TIMEFRAME STRUCTURE:",
    tfLines || "(insufficient candles)",
    "",
    `KEY EXTREMES: ${report.keyExtremes
      .slice(0, 6)
      .map((e) => e.price)
      .join(", ") || "n/a"}`,
    `KEY LEVELS: ${report.keyLevels.slice(0, 8).join(", ") || "n/a"}`,
    "",
    `PRIMARY SCENARIO: ${report.primaryScenario.direction}`,
    `ALTERNATIVE: ${report.alternativeScenario.reasoningSummary}`,
    `INVALIDATION: ${report.invalidation ?? "n/a"}`,
    `ENTRY ZONE: ${report.entryZone ? `${report.entryZone.low} – ${report.entryZone.high}` : "n/a"}`,
    `STOP: ${report.stop ?? "n/a"}`,
    `TARGETS: ${report.targets.join(", ") || "n/a"}`,
    `RISK/REWARD: ${report.riskReward ?? "n/a"}`,
    `CONFIDENCE: ${report.confidence.toFixed(0)}/100`,
    "",
    `DOMINANT FACTORS: ${report.dominantFactors.join(", ") || "n/a"}`,
    `CONFLICTING FACTORS: ${report.conflictingFactors.join(", ") || "n/a"}`,
    `NO-TRADE CONDITIONS: ${report.noTradeConditions.map((r) => r.code).join(", ") || "none"}`,
    `UPCOMING CATALYSTS: ${report.upcomingCatalysts.join("; ") || "none"}`,
    "",
    `DECISION: ${report.decision === "NO_TRADE" ? "NO_TRADE" : `${report.decision} SETUP`}`,
    "",
    "WHY:",
    ...whyLines(report),
    "",
    report.disclaimer,
    "----------------------------------",
  ].join("\n");
}

function sessionLines(report: AnalysisReport): string[] {
  const flag =
    report.session.inSession === undefined ? "" : report.session.inSession ? " (in session)" : " (outside session)";
  return [`SESSION: ${report.session.name}${flag}`, ...report.session.notes.map((note) => `  ${note}`)];
}

function whyLines(report: AnalysisReport): string[] {
  const last = report.explanation.at(-1);
  if (!last) {
    return ["no reasoning chain produced"];
  }
  return [
    `FACT: ${last.fact}`,
    `INTERPRETATION: ${last.interpretation}`,
    `TRANSMISSION: ${last.transmission}`,
    `MARKET IMPACT: ${last.marketImpact}`,
    `TECHNICAL: ${last.technicalConfirmation}`,
    `SCENARIO: ${last.tradeScenario}`,
  ];
}
