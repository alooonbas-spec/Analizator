import { POOR_LIQUIDITY_SCORE } from "../constants.js";
import { DataSufficiency, MarketRegime, NoTradeReasonCode, VolatilityBucket } from "../types/enums.js";
import type { CostBreakdown, EntryChecklist, NoTradeReason } from "../types/analysis.js";
import type { Contradiction } from "./contradiction.js";

export class NoTradeEngine {
  reasons(input: {
    sufficiency: DataSufficiency;
    stale: boolean;
    regime: MarketRegime;
    liquidityScore?: number;
    volatilityBucket: VolatilityBucket;
    eventBlocking: boolean;
    contradictions: Contradiction[];
    entry: EntryChecklist;
    costs: CostBreakdown;
    dataMissing: string[];
    directionalStance: boolean;
  }): NoTradeReason[] {
    const reasons: NoTradeReason[] = [];
    if (input.sufficiency === DataSufficiency.INSUFFICIENT || input.dataMissing.length > 0 && input.sufficiency !== DataSufficiency.SUFFICIENT) {
      if (input.sufficiency === DataSufficiency.INSUFFICIENT) {
        reasons.push({
          code: NoTradeReasonCode.INSUFFICIENT_DATA,
          detail: `DATA INSUFFICIENT: ${input.dataMissing.join(", ") || "critical fields"}`,
        });
      }
    }
    if (input.stale) {
      reasons.push({ code: NoTradeReasonCode.STALE_DATA, detail: "price or critical source is stale" });
    }
    if (input.regime === MarketRegime.UNCERTAIN || input.regime === MarketRegime.TRANSITION) {
      reasons.push({ code: NoTradeReasonCode.UNCERTAIN_REGIME, detail: `regime=${input.regime}` });
    }
    if (input.liquidityScore !== undefined && input.liquidityScore < POOR_LIQUIDITY_SCORE) {
      reasons.push({ code: NoTradeReasonCode.POOR_LIQUIDITY, detail: `liquidityScore=${input.liquidityScore}` });
    }
    if (input.volatilityBucket === VolatilityBucket.EXTREME) {
      reasons.push({ code: NoTradeReasonCode.EXCESSIVE_VOLATILITY, detail: "volatility bucket EXTREME" });
    }
    if (input.eventBlocking) {
      reasons.push({ code: NoTradeReasonCode.EVENT_RISK, detail: "high-impact event too close" });
    }
    if (input.contradictions.some((c) => c.critical)) {
      reasons.push({
        code: NoTradeReasonCode.CONFLICTING_SIGNALS,
        detail: input.contradictions.filter((c) => c.critical).map((c) => c.detail).join("; "),
      });
    }
    if (input.directionalStance) {
      if (!input.entry.context) {
        reasons.push({ code: NoTradeReasonCode.MISSING_CONTEXT, detail: "higher-timeframe context not aligned" });
      }
      if (!input.entry.setup) {
        reasons.push({ code: NoTradeReasonCode.WEAK_SETUP, detail: "setup quality insufficient" });
      }
      if (!input.entry.trigger) {
        reasons.push({ code: NoTradeReasonCode.MISSING_TRIGGER, detail: "no execution trigger" });
      }
      if (!input.entry.risk) {
        reasons.push({ code: NoTradeReasonCode.POOR_RR, detail: "risk/reward gate failed" });
      }
    }
    if (input.costs.veto) {
      reasons.push({
        code: input.costs.vetoReason?.includes("spread") ? NoTradeReasonCode.EXCESSIVE_SPREAD : NoTradeReasonCode.EDGE_LTE_COSTS,
        detail: input.costs.vetoReason ?? "cost veto",
      });
    }
    return reasons;
  }
}
