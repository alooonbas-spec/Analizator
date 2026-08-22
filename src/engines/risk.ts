import {
  DEFAULT_RISK_FRACTION,
  DEFAULT_TARGET_R,
  EXCESSIVE_SPREAD_ATR_FRACTION,
  MIN_EXPECTED_VALUE_R,
  MIN_RISK_REWARD,
  MIN_VALIDATION_SAMPLE,
  STRUCTURAL_STOP_ATR_BUFFER,
} from "../constants.js";
import { TradeDecision } from "../types/enums.js";
import type { CostBreakdown, RiskPlan, StructureSnapshot, VolatilitySnapshot } from "../types/analysis.js";
import type { AccountState, HistoricalTradeStats, MarketSnapshot, TransactionCostSchedule } from "../types/market.js";
import type { Instrument } from "../types/instrument.js";

export interface ScenarioLevels {
  direction: TradeDecision;
  entry: number;
  stop: number;
  targets: number[];
  riskReward?: number;
  invalidation: number;
  entryZone: { low: number; high: number };
}

export class RiskRewardEngine {
  levels(input: {
    price: number;
    direction: TradeDecision;
    higher?: StructureSnapshot;
    volatility: VolatilitySnapshot;
  }): ScenarioLevels | undefined {
    if (input.direction === TradeDecision.NO_TRADE) {
      return undefined;
    }
    const atr = input.volatility.atr;
    if (atr === undefined || atr <= 0) {
      return undefined;
    }
    const long = input.direction === TradeDecision.LONG;
    const atrStop = long
      ? input.price - atr * (1 + STRUCTURAL_STOP_ATR_BUFFER)
      : input.price + atr * (1 + STRUCTURAL_STOP_ATR_BUFFER);
    const structural = long ? input.higher?.lastSwingLow?.price : input.higher?.lastSwingHigh?.price;
    const structuralStop =
      structural === undefined
        ? undefined
        : long
          ? structural - atr * STRUCTURAL_STOP_ATR_BUFFER
          : structural + atr * STRUCTURAL_STOP_ATR_BUFFER;
    const stopCandidate = structuralStop ?? atrStop;
    const stopOnCorrectSide = long ? stopCandidate < input.price : stopCandidate > input.price;
    const stop = stopOnCorrectSide ? stopCandidate : atrStop;
    const risk = Math.abs(input.price - stop);
    if (risk <= 0) {
      return undefined;
    }
    const targets = DEFAULT_TARGET_R.map((r) => (long ? input.price + risk * r : input.price - risk * r));
    const first = targets[0];
    const rr = first === undefined ? undefined : Math.abs(first - input.price) / risk;
    return {
      direction: input.direction,
      entry: input.price,
      stop,
      targets,
      riskReward: rr,
      invalidation: stop,
      entryZone: long
        ? { low: Math.min(input.price, stop + risk * 0.3), high: input.price }
        : { low: input.price, high: Math.max(input.price, stop - risk * 0.3) },
    };
  }
}

export class RiskEngine {
  plan(input: {
    instrument: Instrument;
    account?: AccountState;
    levels?: ScenarioLevels;
    costs: TransactionCostSchedule;
    stats?: HistoricalTradeStats;
  }): RiskPlan {
    const notes: string[] = [];
    if (!input.account) {
      notes.push("account state not supplied — position size not computed");
      return { notes };
    }
    if (!input.levels || input.levels.direction === TradeDecision.NO_TRADE) {
      notes.push("no trade scenario — no position size");
      return { equity: input.account.equity, riskFraction: input.account.riskPerTrade, notes };
    }
    const riskFraction = input.account.riskPerTrade > 0 ? input.account.riskPerTrade : DEFAULT_RISK_FRACTION;
    const riskAmount = input.account.equity * riskFraction;
    const stopDistance = Math.abs(input.levels.entry - input.levels.stop);
    const tickValue = input.instrument.tickSize * input.instrument.pointValue;
    notes.push("position size is derived from risk amount, not the reverse");
    if (stopDistance <= 0 || tickValue <= 0) {
      notes.push("stop distance or tick value invalid");
      return { equity: input.account.equity, riskFraction, riskAmount, stopDistance, tickValue, notes };
    }
    const ticks = stopDistance / input.instrument.tickSize;
    const dollarPerUnit = ticks * tickValue;
    const positionSize = dollarPerUnit > 0 ? riskAmount / dollarPerUnit : undefined;
    const expectedLoss = riskAmount;
    const expectedReward =
      input.levels.riskReward !== undefined ? riskAmount * input.levels.riskReward : undefined;
    const kelly = kellyFraction(input.stats);
    if (kelly === undefined) {
      notes.push("Kelly fraction not computed — historical R sample missing or below the validation floor");
    } else {
      notes.push("Kelly is a sizing identity from the supplied sample, not a forecast that the sample will repeat");
    }
    return {
      equity: input.account.equity,
      riskFraction,
      riskAmount,
      stopDistance,
      positionSize,
      expectedLoss,
      expectedReward,
      tickValue,
      kellyFraction: kelly,
      notes,
    };
  }
}

function kellyFraction(stats: HistoricalTradeStats | undefined): number | undefined {
  if (!stats || stats.sampleSize < MIN_VALIDATION_SAMPLE) {
    return undefined;
  }
  if (stats.winRate === undefined || stats.averageWinR === undefined || stats.averageLossR === undefined) {
    return undefined;
  }
  const payoff = Math.abs(stats.averageWinR) / Math.abs(stats.averageLossR);
  if (!(payoff > 0) || !Number.isFinite(payoff)) {
    return undefined;
  }
  const raw = stats.winRate - (1 - stats.winRate) / payoff;
  if (!Number.isFinite(raw)) {
    return undefined;
  }
  return Math.max(0, Math.min(1, raw));
}

export class CostEngine {
  evaluate(input: {
    snapshot: MarketSnapshot;
    levels?: ScenarioLevels;
    volatility: VolatilitySnapshot;
    historicalEvR?: number;
  }): CostBreakdown {
    const c = input.snapshot.costs;
    const components: Record<string, number> = {
      spread: c.spread,
      commission: c.commission,
      slippage: c.slippage,
    };
    let friction = c.spread + c.commission + c.slippage;
    if (c.borrowCost !== undefined) {
      components.borrowCost = c.borrowCost;
      friction += c.borrowCost;
    }
    if (c.exchangeFees !== undefined) {
      components.exchangeFees = c.exchangeFees;
      friction += c.exchangeFees;
    }
    if (c.financingCost !== undefined) {
      components.financingCost = c.financingCost;
      friction += c.financingCost;
    }
    let carry = 0;
    if (c.funding !== undefined) {
      components.funding = c.funding;
      carry += c.funding;
    }
    if (c.swap !== undefined) {
      components.swap = c.swap;
      carry += c.swap;
    }
    const totalAbsolute = friction + carry;
    const risk = input.levels ? Math.abs(input.levels.entry - input.levels.stop) : undefined;
    const totalAsR = risk && risk > 0 ? totalAbsolute / risk : undefined;
    const atr = input.volatility.atr;
    const spreadExcessive = atr !== undefined && atr > 0 && c.spread > atr * EXCESSIVE_SPREAD_ATR_FRACTION;
    const edge = input.historicalEvR;
    const edgeAfterCosts = edge !== undefined && totalAsR !== undefined ? edge - totalAsR : undefined;
    let veto = false;
    let vetoReason: string | undefined;
    if (spreadExcessive) {
      veto = true;
      vetoReason = "excessive spread versus ATR";
    }
    if (edgeAfterCosts !== undefined && edgeAfterCosts <= MIN_EXPECTED_VALUE_R) {
      veto = true;
      vetoReason = "expected edge <= transaction costs";
    }
    if (input.levels?.riskReward !== undefined && input.levels.riskReward < MIN_RISK_REWARD) {
      veto = true;
      vetoReason = "risk/reward below minimum after structural stop placement";
    }
    return { totalAbsolute, totalAsR, components, edgeAfterCosts, veto, vetoReason };
  }
}

export class ExpectedValueEngine {
  value(stats: MarketSnapshot["historicalStats"], costR?: number): number | undefined {
    if (!stats || stats.sampleSize < 30) {
      if (stats?.expectancyR === undefined) {
        return undefined;
      }
      return costR !== undefined ? stats.expectancyR - costR : stats.expectancyR;
    }
    if (stats.expectancyR !== undefined) {
      return costR !== undefined ? stats.expectancyR - costR : stats.expectancyR;
    }
    if (stats.winRate === undefined || stats.averageWinR === undefined || stats.averageLossR === undefined) {
      return undefined;
    }
    const ev = stats.winRate * stats.averageWinR - (1 - stats.winRate) * Math.abs(stats.averageLossR);
    return costR !== undefined ? ev - costR : ev;
  }
}
