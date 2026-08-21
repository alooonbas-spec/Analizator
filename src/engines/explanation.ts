import { TradeDecision } from "../types/enums.js";
import type { ReasoningStep, WeightedScores } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import type { Contradiction } from "./contradiction.js";

export class ExplanationEngine {
  explain(input: {
    snapshot: MarketSnapshot;
    scores: WeightedScores;
    decision: TradeDecision;
    contradictions: Contradiction[];
    summaryFacts: string[];
  }): ReasoningStep[] {
    const facts = input.summaryFacts.length > 0 ? input.summaryFacts : ["snapshot received with quoted price and candle history where provided"];
    const steps: ReasoningStep[] = facts.slice(0, 6).map((fact) => ({
      fact,
      interpretation: interpret(fact, input.scores),
      transmission: transmission(input.snapshot),
      marketImpact: impact(input.decision, input.contradictions),
    }));
    steps.push({
      fact: `aggregated net score ${input.scores.net.toFixed(1)} with confidence ${input.scores.confidence.toFixed(1)} (agreement quality, not P(profit))`,
      interpretation: "confidence measures how consistent the available engines are, not how likely a trade is to win",
      transmission: "weights come from the asset-class adapter and current regime, not a universal mix",
      marketImpact: `decision=${input.decision} — not a prediction that price must move that way`,
    });
    return steps;
  }
}

function interpret(fact: string, scores: WeightedScores): string {
  if (scores.net > 15) {
    return `${fact} is read as supportive of a constructive (long) bias in the current sample`;
  }
  if (scores.net < -15) {
    return `${fact} is read as supportive of a defensive (short) bias in the current sample`;
  }
  return `${fact} does not create a dominant directional interpretation`;
}

function transmission(snapshot: MarketSnapshot): string {
  return `asset class ${snapshot.instrument.assetClass} transmits through its adapter drivers rather than a generic BUY/SELL rule`;
}

function impact(decision: TradeDecision, contradictions: Contradiction[]): string {
  if (contradictions.some((c) => c.critical)) {
    return "critical contradiction → NO_TRADE until the conflict resolves";
  }
  if (decision === TradeDecision.NO_TRADE) {
    return "no actionable trade: wait for context + structure + setup + trigger + risk";
  }
  return `data support a ${decision} scenario that is invalidated by the stated stop`;
}
