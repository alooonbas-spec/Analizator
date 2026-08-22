import { EVENT_RISK_BLOCK_MS } from "../constants.js";
import { TradeDecision } from "../types/enums.js";
import type { AnalysisReport } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";

export const ScenarioStatus = {
  STILL_VALID: "STILL_VALID",
  INVALIDATED: "INVALIDATED",
  SUPERSEDED: "SUPERSEDED",
  NO_ACTIVE_SCENARIO: "NO_ACTIVE_SCENARIO",
  INSUFFICIENT: "INSUFFICIENT",
} as const;
export type ScenarioStatus = (typeof ScenarioStatus)[keyof typeof ScenarioStatus];

export interface ScenarioRecheck {
  status: ScenarioStatus;
  symbol: string;
  previousDecision: AnalysisReport["decision"];
  previousInvalidation?: number;
  currentPrice: number;
  notes: string[];
}

/**
 * Rechecks a prior scenario against a caller-supplied later snapshot.
 * Does not invent a mark-to-market price. Invalidation is the stated
 * level; a changed later analysis is supersession, not a rewritten past.
 */
export class ScenarioMonitor {
  recheck(previous: AnalysisReport, current: MarketSnapshot, nextReport?: AnalysisReport): ScenarioRecheck {
    const notes: string[] = [];
    if (current.instrument.symbol !== previous.instrument.symbol) {
      return {
        status: ScenarioStatus.INSUFFICIENT,
        symbol: previous.instrument.symbol,
        previousDecision: previous.decision,
        previousInvalidation: previous.invalidation,
        currentPrice: current.quote.price,
        notes: [
          `current snapshot is ${current.instrument.symbol}, previous scenario is ${previous.instrument.symbol} — not compared`,
        ],
      };
    }
    if (previous.decision === TradeDecision.NO_TRADE) {
      return {
        status: ScenarioStatus.NO_ACTIVE_SCENARIO,
        symbol: previous.instrument.symbol,
        previousDecision: previous.decision,
        currentPrice: current.quote.price,
        notes: ["previous decision was NO_TRADE — there is no live invalidation to test"],
      };
    }
    if (previous.invalidation === undefined) {
      return {
        status: ScenarioStatus.INSUFFICIENT,
        symbol: previous.instrument.symbol,
        previousDecision: previous.decision,
        currentPrice: current.quote.price,
        notes: ["previous scenario has no invalidation level — cannot recheck without inventing one"],
      };
    }
    const long = previous.decision === TradeDecision.LONG;
    const broken = long ? current.quote.price <= previous.invalidation : current.quote.price >= previous.invalidation;
    if (broken) {
      notes.push(
        `price ${current.quote.price} is through invalidation ${previous.invalidation} for ${previous.decision}`,
      );
      return {
        status: ScenarioStatus.INVALIDATED,
        symbol: previous.instrument.symbol,
        previousDecision: previous.decision,
        previousInvalidation: previous.invalidation,
        currentPrice: current.quote.price,
        notes,
      };
    }
    const blockingEvent = current.events.some((event) => {
      const delta = event.timestamp.getTime() - current.asOf.getTime();
      return delta >= 0 && delta <= EVENT_RISK_BLOCK_MS && event.importance >= 80;
    });
    if (blockingEvent) {
      notes.push("high-impact event is now inside the NO_TRADE window — re-run analysis; price has not broken invalidation");
    }
    if (nextReport && nextReport.decision !== previous.decision) {
      notes.push(
        `later analysis decision ${nextReport.decision} differs from ${previous.decision} without a price break — new information superseded the call`,
      );
      return {
        status: ScenarioStatus.SUPERSEDED,
        symbol: previous.instrument.symbol,
        previousDecision: previous.decision,
        previousInvalidation: previous.invalidation,
        currentPrice: current.quote.price,
        notes,
      };
    }
    notes.push(`price ${current.quote.price} remains on the valid side of ${previous.invalidation}`);
    return {
      status: ScenarioStatus.STILL_VALID,
      symbol: previous.instrument.symbol,
      previousDecision: previous.decision,
      previousInvalidation: previous.invalidation,
      currentPrice: current.quote.price,
      notes,
    };
  }
}

export function formatRecheck(result: ScenarioRecheck): string {
  return [
    `RECHECK ${result.symbol}: ${result.status}`,
    `previous=${result.previousDecision} invalidation=${result.previousInvalidation ?? "n/a"} price=${result.currentPrice}`,
    ...result.notes.map((note) => `  ${note}`),
    "Recheck uses the caller-supplied snapshot only. It does not fetch a live price.",
  ].join("\n");
}
