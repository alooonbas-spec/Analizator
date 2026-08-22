import type { AssetClass, ContractType, FactorTier, StrategyStyle } from "./enums.js";

export interface TradingHours {
  timezone: string;
  sessions: ReadonlyArray<{
    name: string;
    open: string;
    close: string;
  }>;
}

export interface Instrument {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  sector?: string;
  country?: string;
  currency: string;
  quoteCurrency: string;
  exchange?: string;
  venue?: string;
  session?: string;
  contractType: ContractType;
  tickSize: number;
  pointValue: number;
  lotSize: number;
  margin?: number;
  leverage?: number;
  commission: number;
  spread: number;
  liquidity?: number;
  averageVolume?: number;
  volatility?: number;
  tradingHours?: TradingHours;
  baseSymbol?: string;
  quoteSymbol?: string;
}

export interface InstrumentDriver {
  name: string;
  tier: FactorTier;
  description: string;
}

export interface InstrumentProfile {
  instrumentId: string;
  assetClass: AssetClass;
  primaryDrivers: InstrumentDriver[];
  secondaryDrivers: InstrumentDriver[];
  tertiaryDrivers: InstrumentDriver[];
  relativeValueFrame: string;
  relevantFundamentals: readonly string[];
  relevantEvents: readonly string[];
  relevantIntermarket: readonly string[];
  relevantSentiment: readonly string[];
  relevantRiskFactors: readonly string[];
  relevantExecutionMetrics: readonly string[];
  criticalData: readonly string[];
}

export interface TimeframeSpec {
  id: string;
  role: "HIGHER" | "MIDDLE" | "LOWER";
  milliseconds: number;
}

export const DEFAULT_TIMEFRAME_STACK: readonly TimeframeSpec[] = [
  { id: "D1", role: "HIGHER", milliseconds: 86_400_000 },
  { id: "H4", role: "MIDDLE", milliseconds: 14_400_000 },
  { id: "H1", role: "MIDDLE", milliseconds: 3_600_000 },
  { id: "M15", role: "LOWER", milliseconds: 900_000 },
  { id: "M5", role: "LOWER", milliseconds: 300_000 },
  { id: "M1", role: "LOWER", milliseconds: 60_000 },
];

export interface AnalysisOptions {
  timeframes?: readonly TimeframeSpec[];
  tradingStyle?: StrategyStyle;
  asOf?: Date;
  allowPartialData?: boolean;
  halt?: boolean;
  haltReason?: string;
  /**
   * Instrument id the caller believes it fetched (e.g. what it asked a
   * MarketDataProvider for). If supplied and it does not match
   * snapshot.instrument.id, analyze() throws MarketDataIntegrityError
   * instead of silently analyzing the wrong instrument's data.
   */
  expectedInstrumentId?: string;
}
