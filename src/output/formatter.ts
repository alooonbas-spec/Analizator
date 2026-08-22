import type { AnalysisReport } from "../types/analysis.js";

export function formatDecisionCard(report: AnalysisReport): string {
  const tfLines = Object.entries(report.multiTimeframe)
    .map(([id, snap]) => `${id}: ${snap.trendAligned}`)
    .join("\n");
  return [
    "----------------------------------",
    `INSTRUMENT: ${report.instrument.symbol}`,
    `ASSET CLASS: ${report.assetClass}`,
    `DATA MODE: ${report.dataMode ?? "UNSPECIFIED — caller did not declare REAL/DEMO/MOCK/SYNTHETIC"}`,
    `DATA SOURCE: ${report.dataSource}`,
    `DATA TIMESTAMP: ${report.asOf.toISOString()}`,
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
    `LIQUIDITY LEVELS: ${report.liquidityLevels.slice(0, 8).join(", ") || "n/a (not supplied)"}`,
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
    ...entryLines(report),
    ...costLines(report),
    `SIZE: ${report.risk.positionSize === undefined ? "n/a" : report.risk.positionSize.toFixed(4)}`,
    `KELLY: ${report.risk.kellyFraction === undefined ? "n/a" : report.risk.kellyFraction.toFixed(3)}`,
    `DATA: ${report.sufficiency}${report.dataQuality.some((q) => q.stale) ? " STALE" : ""}`,
    `ORDER FLOW: ${report.orderFlow.alignment}`,
    ...gapLines(report),
    ...waitLines(report),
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

function yn(value: boolean): string {
  return value ? "yes" : "no";
}

function entryLines(report: AnalysisReport): string[] {
  const e = report.entry;
  return [
    `ENTRY GATES: context=${yn(e.context)} structure=${yn(e.structure)} setup=${yn(e.setup)} trigger=${yn(e.trigger)} risk=${yn(e.risk)}`,
  ];
}

function costLines(report: AnalysisReport): string[] {
  const parts = Object.entries(report.costs.components).map(([name, value]) => `${name}=${value}`);
  const missing: string[] = [];
  if (report.costs.components.funding === undefined) {
    missing.push("funding");
  }
  if (report.costs.components.swap === undefined) {
    missing.push("swap");
  }
  return [
    `COSTS: ${parts.join(" ")}${report.costs.veto ? ` VETO ${report.costs.vetoReason}` : ""}`,
    missing.length > 0 ? `  not supplied (not invented): ${missing.join(", ")}` : "  signed carry (funding/swap) included as supplied",
  ];
}

function gapLines(report: AnalysisReport): string[] {
  const critical = report.completeness.critical.map((g) => g.field).join(", ") || "none";
  const optional = report.completeness.optional.map((g) => g.field).join(", ") || "none";
  return [`GAPS: critical=${critical}`, `  optional (not invented): ${optional}`];
}

function waitLines(report: AnalysisReport): string[] {
  if (report.waitConditions.length === 0) {
    return ["WAIT: none — recheck invalidation and new information; this is not set-and-forget"];
  }
  return ["WAIT:", ...report.waitConditions.map((w) => `  ${w.gate}: ${w.needed}`)];
}
