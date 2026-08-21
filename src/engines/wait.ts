import { Stance, TradeDecision } from "../types/enums.js";
import type { CompletenessReport, EntryChecklist, NoTradeReason, OrderFlowReading, WaitCondition } from "../types/analysis.js";

/**
 * Turns a NO_TRADE into an explicit wait list. This is not a shopping
 * list of indicators to flip — it restates failed gates in plain language.
 */
export class WaitConditionEngine {
  conditions(input: {
    decision: TradeDecision;
    stance: Stance;
    entry: EntryChecklist;
    reasons: readonly NoTradeReason[];
    orderFlow: OrderFlowReading;
    completeness: CompletenessReport;
  }): WaitCondition[] {
    const items: WaitCondition[] = [];
    if (input.decision === TradeDecision.NO_TRADE) {
      if (!input.entry.context) {
        items.push({ gate: "context", needed: "higher-timeframe context aligned with a directional stance, without a blocking event" });
      }
      if (!input.entry.structure) {
        items.push({ gate: "structure", needed: "higher-timeframe structure aligned with stance" });
      }
      if (!input.entry.setup) {
        items.push({ gate: "setup", needed: "behavioral model, pullback, or breakout class" });
      }
      if (!input.entry.trigger) {
        items.push({ gate: "trigger", needed: "lower-timeframe reclaim, sweep, or confirmed breakout" });
      }
      if (!input.entry.risk) {
        items.push({ gate: "risk", needed: "structural stop with R/R at or above the minimum after costs" });
      }
      for (const reason of input.reasons) {
        items.push({ gate: reason.code, needed: reason.detail });
      }
      for (const gap of input.completeness.critical) {
        items.push({ gate: `data:${gap.field}`, needed: gap.note });
      }
    }
    const longish = input.stance === Stance.LONG || input.stance === Stance.STRONG_LONG;
    const shortish = input.stance === Stance.SHORT || input.stance === Stance.STRONG_SHORT;
    const opposed =
      (longish && input.orderFlow.alignment === "NEGATIVE") ||
      (shortish && input.orderFlow.alignment === "POSITIVE");
    if (opposed) {
      items.push({
        gate: "order_flow",
        needed: "tape is opposed to stance — not a veto and not a fact; do not treat CVD as causation",
      });
    }
    return dedupe(items);
  }
}

function dedupe(items: WaitCondition[]): WaitCondition[] {
  const seen = new Set<string>();
  const out: WaitCondition[] = [];
  for (const item of items) {
    if (seen.has(item.gate)) {
      continue;
    }
    seen.add(item.gate);
    out.push(item);
  }
  return out;
}
