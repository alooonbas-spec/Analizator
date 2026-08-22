import type { AssetClassAdapter } from "../adapters/types.js";
import { DEFAULT_TIMEFRAME_STACK } from "../types/instrument.js";
import type { CompletenessReport, DataGap } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";

/**
 * Lists what the snapshot actually contains. Missing optional series are
 * gaps, not zeros — the engine does not invent them.
 */
export class DataCompletenessEngine {
  audit(snapshot: MarketSnapshot, adapter: AssetClassAdapter, htfId?: string): CompletenessReport {
    const tf = htfId ?? DEFAULT_TIMEFRAME_STACK[0]?.id ?? "D1";
    const critical: DataGap[] = [];
    const optional: DataGap[] = [];
    const notes = ["missing optional fields are omitted, not filled with synthetic values"];

    for (const req of adapter.criticalData()) {
      if (req === "quote" && !(snapshot.quote.price > 0)) {
        critical.push({ field: "quote", severity: "critical", note: "price missing or non-positive" });
      }
      if (req === "higher-timeframe candles" && (snapshot.candles[tf]?.length ?? 0) < 20) {
        critical.push({
          field: "higher-timeframe candles",
          severity: "critical",
          note: `${tf} series has ${snapshot.candles[tf]?.length ?? 0} bars`,
        });
      }
      if (req === "costs" && snapshot.costs === undefined) {
        critical.push({ field: "costs", severity: "critical", note: "transaction cost schedule missing" });
      }
    }

    pushOptional(optional, snapshot.costs.funding === undefined, "funding", "carry not supplied");
    pushOptional(optional, snapshot.costs.swap === undefined, "swap", "swap not supplied");
    pushOptional(optional, snapshot.instrument.tradingHours === undefined, "tradingHours", "in-session cannot be computed from a city name");
    pushOptional(optional, snapshot.orderFlow === undefined, "orderFlow", "tape/CVD/imbalance not supplied");
    pushOptional(optional, snapshot.impliedVolatility === undefined, "impliedVolatility", "IV not supplied");
    pushOptional(optional, snapshot.liquidity?.openInterest === undefined, "openInterest", "OI not supplied");
    pushOptional(optional, snapshot.liquidity?.volumeProfile === undefined, "volumeProfile", "profile not supplied");
    pushOptional(optional, !snapshot.liquidity?.zones?.length, "liquidityZones", "zones not supplied");
    pushOptional(optional, snapshot.historicalStats === undefined, "historicalStats", "Kelly/EV sample not supplied");
    pushOptional(optional, !snapshot.centralBank?.length, "centralBank", "policy path not supplied");
    pushOptional(optional, snapshot.geopolitics.length === 0, "geopolitics", "no geopolitical events supplied");

    return { critical, optional, notes };
  }
}

export function formatCompleteness(report: CompletenessReport): string {
  const crit = report.critical.map((g) => `${g.field}: ${g.note}`).join("; ") || "none";
  const opt = report.optional.map((g) => g.field).join(", ") || "none";
  return [
    `CRITICAL GAPS: ${crit}`,
    `OPTIONAL GAPS (not invented): ${opt}`,
    ...report.notes.map((n) => `  ${n}`),
  ].join("\n");
}

function pushOptional(bucket: DataGap[], missing: boolean, field: string, note: string): void {
  if (missing) {
    bucket.push({ field, severity: "optional", note });
  }
}
