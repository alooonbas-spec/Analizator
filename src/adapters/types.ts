import type { Instrument, InstrumentProfile } from "../types/instrument.js";
import type { FactorWeightMap } from "../types/analysis.js";
import type { AssetClass, MarketRegime, StrategyStyle } from "../types/enums.js";

export interface WeightingContext {
  assetClass: AssetClass;
  regime: MarketRegime;
  timeframe?: string;
  tradingStyle?: StrategyStyle;
  session?: string;
  eventRisk: number;
}

export interface RelativeValueFrame {
  description: string;
  legs: string[];
}

export interface AssetClassAdapter {
  readonly assetClass: AssetClass;
  profile(instrument: Instrument): InstrumentProfile;
  relevantFundamentals(): readonly string[];
  relevantEvents(): readonly string[];
  relevantIntermarket(): readonly string[];
  relevantSentiment(): readonly string[];
  relevantRiskFactors(): readonly string[];
  relevantExecutionMetrics(): readonly string[];
  defaultWeights(context: WeightingContext): FactorWeightMap;
  relativeValueFrame(instrument: Instrument): RelativeValueFrame;
  criticalData(): readonly string[];
}

export function normalizeWeights(weights: FactorWeightMap): FactorWeightMap {
  const total = Object.values(weights).reduce((sum, v) => sum + v, 0);
  if (total <= 0) {
    throw new Error("factor weights must sum to a positive number");
  }
  const next = { ...weights };
  for (const key of Object.keys(next) as (keyof FactorWeightMap)[]) {
    next[key] = next[key] / total;
  }
  return next;
}

export function applyRegimeTilt(weights: FactorWeightMap, regime: MarketRegime): FactorWeightMap {
  const next = { ...weights };
  if (regime === "HIGH_VOLATILITY" || regime === "EVENT_DRIVEN") {
    next.eventRisk *= 1.4;
    next.volatility *= 1.3;
    next.liquidity *= 1.2;
  }
  if (regime === "TREND_UP" || regime === "TREND_DOWN") {
    next.structure *= 1.2;
    next.momentum *= 1.15;
  }
  if (regime === "RANGE" || regime === "ACCUMULATION" || regime === "DISTRIBUTION") {
    next.liquidity *= 1.2;
    next.structure *= 1.1;
  }
  if (regime === "UNCERTAIN" || regime === "TRANSITION") {
    next.eventRisk *= 1.3;
    next.regime *= 0.7;
  }
  return normalizeWeights(next);
}
