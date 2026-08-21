import { MIN_RISK_REWARD } from "../constants.js";
import { MarketRegime, Stance, StrategyStyle, TradeDecision } from "../types/enums.js";
import type { BehavioralMatch, BreakoutAssessment, EntryChecklist, StructureSnapshot, VolatilitySnapshot } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import { BreakoutClass } from "../types/enums.js";

export class EntryEngine {
  checklist(input: {
    stance: Stance;
    regime: MarketRegime;
    higher?: StructureSnapshot;
    middle?: StructureSnapshot;
    lower?: StructureSnapshot;
    breakout: BreakoutAssessment;
    behavioral: BehavioralMatch[];
    riskReward?: number;
    eventBlocking: boolean;
  }): EntryChecklist {
    const notes: string[] = [];
    const longish = input.stance === Stance.LONG || input.stance === Stance.STRONG_LONG;
    const shortish = input.stance === Stance.SHORT || input.stance === Stance.STRONG_SHORT;
    const context =
      !input.eventBlocking &&
      input.regime !== MarketRegime.UNCERTAIN &&
      input.regime !== MarketRegime.TRANSITION &&
      (longish || shortish);
    if (!context) {
      notes.push("context missing: uncertain/transition regime, blocked event, or no directional stance");
    }
    const structure =
      (longish && input.higher?.trendAligned === "POSITIVE") ||
      (shortish && input.higher?.trendAligned === "NEGATIVE");
    if (!structure) {
      notes.push("structure does not align with stance on the higher timeframe");
    }
    const setup =
      input.behavioral.length > 0 ||
      input.breakout.classification !== BreakoutClass.NO_BREAKOUT ||
      (longish && input.middle?.trendAligned === "NEGATIVE") ||
      (shortish && input.middle?.trendAligned === "POSITIVE");
    if (!setup) {
      notes.push("no behavioral model, pullback, or breakout class to act as a setup");
    }
    const trigger =
      (longish &&
        (input.lower?.trendAligned === "POSITIVE" ||
          input.breakout.classification === BreakoutClass.FALSE_BREAKOUT)) ||
      (shortish &&
        (input.lower?.trendAligned === "NEGATIVE" ||
          input.breakout.classification === BreakoutClass.FAILED_BREAKOUT)) ||
      input.breakout.classification === BreakoutClass.BREAKOUT_RETEST ||
      input.breakout.classification === BreakoutClass.TRUE_BREAKOUT;
    if (!trigger) {
      notes.push("no lower-timeframe trigger (reclaim, sweep, or confirmed breakout)");
    }
    const risk = (input.riskReward ?? 0) >= MIN_RISK_REWARD;
    if (!risk) {
      notes.push(`R/R ${input.riskReward ?? "n/a"} below minimum ${MIN_RISK_REWARD}`);
    }
    notes.push("macro or technical score > 0 is never a sufficient entry by itself");
    return { context, structure: Boolean(structure), setup, trigger, risk, notes };
  }

  decision(checklist: EntryChecklist, stance: Stance): TradeDecision {
    const ready = checklist.context && checklist.structure && checklist.setup && checklist.trigger && checklist.risk;
    if (!ready) {
      return TradeDecision.NO_TRADE;
    }
    if (stance === Stance.LONG || stance === Stance.STRONG_LONG) {
      return TradeDecision.LONG;
    }
    if (stance === Stance.SHORT || stance === Stance.STRONG_SHORT) {
      return TradeDecision.SHORT;
    }
    return TradeDecision.NO_TRADE;
  }
}

export class StrategyClassifier {
  classify(input: {
    style?: StrategyStyle;
    holdingHintMs?: number;
    volatility: VolatilitySnapshot;
    snapshot: MarketSnapshot;
  }): StrategyStyle {
    if (input.style) {
      return input.style;
    }
    const costs = input.snapshot.costs.spread + input.snapshot.costs.commission + input.snapshot.costs.slippage;
    const atr = input.volatility.atr ?? 0;
    const expensive = atr > 0 && costs / atr > 0.2;
    if (input.holdingHintMs !== undefined && input.holdingHintMs <= 15 * 60 * 1000) {
      return expensive ? StrategyStyle.DAY_TRADING : StrategyStyle.SCALPING;
    }
    if (input.holdingHintMs !== undefined && input.holdingHintMs <= 24 * 60 * 60 * 1000) {
      return StrategyStyle.DAY_TRADING;
    }
    if (input.holdingHintMs !== undefined && input.holdingHintMs <= 14 * 24 * 60 * 60 * 1000) {
      return StrategyStyle.SWING;
    }
    if (input.holdingHintMs !== undefined && input.holdingHintMs > 90 * 24 * 60 * 60 * 1000) {
      return StrategyStyle.INVESTING;
    }
    if (input.volatility.bucket === "LOW" && !expensive) {
      return StrategyStyle.SWING;
    }
    return StrategyStyle.SWING;
  }
}
