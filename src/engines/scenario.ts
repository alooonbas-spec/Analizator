import { TimeHorizon, TradeDecision } from "../types/enums.js";
import type { NarrativeScenario, TradeScenario, WeightedScores } from "../types/analysis.js";
import type { Contradiction } from "./contradiction.js";
import type { ScenarioLevels } from "./risk.js";
import { ScenarioKind } from "../types/enums.js";

export class TradeScenarioEngine {
  primary(input: {
    symbol: string;
    decision: TradeDecision;
    levels?: ScenarioLevels;
    confidence: number;
    dominant: string[];
    conflicting: string[];
    catalysts: string[];
    risks: string[];
    summary: string;
  }): TradeScenario {
    return {
      instrument: input.symbol,
      direction: input.decision,
      entryZone: input.levels?.entryZone,
      invalidation: input.levels?.invalidation,
      stop: input.levels?.stop,
      target1: input.levels?.targets[0],
      target2: input.levels?.targets[1],
      target3: input.levels?.targets[2],
      riskReward: input.levels?.riskReward,
      timeHorizon: TimeHorizon.SHORT,
      confidence: input.confidence,
      dominantFactors: input.dominant,
      conflictingFactors: input.conflicting,
      catalysts: input.catalysts,
      risks: input.risks,
      reasoningSummary: input.summary,
    };
  }

  alternative(primary: TradeScenario): TradeScenario {
    if (primary.direction === TradeDecision.NO_TRADE) {
      return {
        ...primary,
        direction: TradeDecision.NO_TRADE,
        reasoningSummary: "No alternative actionable scenario while the primary decision is NO_TRADE.",
      };
    }
    return {
      ...primary,
      direction: TradeDecision.NO_TRADE,
      reasoningSummary: "Alternative: range continuation / wait — the primary scenario is invalidated if structure fails.",
      confidence: Math.max(0, primary.confidence - 20),
    };
  }
}

export class ScenarioAnalysisEngine {
  narratives(input: {
    scores: WeightedScores;
    contradictions: Contradiction[];
    decision: TradeDecision;
  }): NarrativeScenario[] {
    const hasProb = false;
    void hasProb;
    const base: NarrativeScenario = {
      kind: ScenarioKind.BASE,
      trigger: "current evidence stack holds and no blocking event prints",
      expectedReaction: decisionText(input.decision),
      invalidation: "structural invalidation or a critical contradiction",
      timeHorizon: TimeHorizon.SHORT,
    };
    const bull: NarrativeScenario = {
      kind: ScenarioKind.BULL,
      trigger: "follow-through above structure with supportive flows",
      expectedReaction: "data would support a long continuation scenario, not a guaranteed rally",
      invalidation: "failure back inside the prior range",
      timeHorizon: TimeHorizon.SHORT,
    };
    const bear: NarrativeScenario = {
      kind: ScenarioKind.BEAR,
      trigger: "break of structural low / failed breakout",
      expectedReaction: "data would support a defensive / short scenario, not a guaranteed decline",
      invalidation: "reclaim of the broken level",
      timeHorizon: TimeHorizon.SHORT,
    };
    const risk: NarrativeScenario = {
      kind: ScenarioKind.RISK,
      trigger: "event print, liquidity air-pocket, or regime shift",
      expectedReaction: "widen uncertainty; prefer NO_TRADE until transmission is observed",
      invalidation: "event passes without structure break",
      timeHorizon: TimeHorizon.IMMEDIATE,
    };
    return [base, bull, bear, risk].map((n) => ({
      ...n,
      probability: undefined,
      probabilityBasis: "no objective probability model supplied — probabilities are not invented",
    }));
  }
}

function decisionText(decision: TradeDecision): string {
  switch (decision) {
    case TradeDecision.LONG:
      return "conditions support a long scenario if entry gates remain intact";
    case TradeDecision.SHORT:
      return "conditions support a short scenario if entry gates remain intact";
    default:
      return "wait / no trade while edge, structure, or risk gates fail";
  }
}
