import type { DataMode, SourceRank, TimeHorizon } from "./enums.js";
import type { Instrument } from "./instrument.js";

export interface DataSourceRef {
  source: string;
  rank: SourceRank;
  timestamp: Date;
  reliability: number;
  coverage: number;
  url?: string;
}

export interface DataQualityReport {
  source: DataSourceRef;
  freshnessMs: number;
  stale: boolean;
  usable: boolean;
  notes: string[];
}

export interface Candle {
  timeframe: string;
  openTime: Date;
  closeTime: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  source: DataSourceRef;
}

export interface PriceQuote {
  price: number;
  bid?: number;
  ask?: number;
  timestamp: Date;
  source: DataSourceRef;
}

export interface FundamentalObservation {
  name: string;
  value: number;
  unit?: string;
  directionHint?: number;
  timeHorizon: TimeHorizon;
  source: DataSourceRef;
  notes?: string;
}

export interface MacroPrint {
  name: string;
  actual?: number;
  forecast?: number;
  previous?: number;
  surprise?: number;
  importance: number;
  direction?: number;
  marketExpectation?: string;
  expectedPersistence?: number;
  timestamp: Date;
  source: DataSourceRef;
}

export interface CentralBankState {
  institution: string;
  policyRate?: number;
  expectedFutureRate?: number;
  balanceSheet?: number;
  qeQtStance?: "QE" | "QT" | "NEUTRAL" | "UNKNOWN";
  forwardGuidance?: string;
  lastDecision?: string;
  votingSplit?: string;
  projections?: string;
  source: DataSourceRef;
}

export interface GeopoliticalEvent {
  name: string;
  mechanism: string;
  affectedCountries: string[];
  affectedIndustries: string[];
  affectedCurrencies: string[];
  affectedCommodities: string[];
  affectedCompanies: string[];
  riskSentimentImpact?: number;
  supplyChainImpact?: number;
  capitalFlowImpact?: number;
  importance: number;
  timestamp: Date;
  source: DataSourceRef;
}

export interface IntermarketSeries {
  name: string;
  peer: string;
  currentCorrelation?: number;
  historicalCorrelation?: number;
  regime?: string;
  timeframe: string;
  stability?: number;
  source: DataSourceRef;
  returnsA?: number[];
  returnsB?: number[];
}

export interface SentimentObservation {
  name: string;
  value: number;
  scaleMin: number;
  scaleMax: number;
  source: DataSourceRef;
  notes?: string;
}

export interface LiquidityObservation {
  volume?: number;
  volumeProfile?: ReadonlyArray<{ price: number; volume: number }>;
  openInterest?: number;
  bid?: number;
  ask?: number;
  spread?: number;
  liquidityScore?: number;
  zones?: ReadonlyArray<{ price: number; score: number; label: string }>;
  source: DataSourceRef;
}

export interface RelativeValueObservation {
  pair: string;
  kind: string;
  value: number;
  source: DataSourceRef;
  notes?: string;
}

export interface CalendarEvent {
  name: string;
  category: string;
  timestamp: Date;
  importance: number;
  expectedImpact?: string;
  historicalReaction?: string;
  currentPositioning?: string;
  source: DataSourceRef;
}

export interface TransactionCostSchedule {
  spread: number;
  commission: number;
  slippage: number;
  funding?: number;
  swap?: number;
  borrowCost?: number;
  exchangeFees?: number;
  financingCost?: number;
  currency: string;
}

export interface AccountState {
  equity: number;
  currency: string;
  riskPerTrade: number;
  usedMargin?: number;
}

export interface HistoricalTradeStats {
  sampleSize: number;
  winRate?: number;
  averageWinR?: number;
  averageLossR?: number;
  profitFactor?: number;
  expectancyR?: number;
}

export interface MarketSnapshot {
  asOf: Date;
  instrument: Instrument;
  /**
   * Provenance of this whole snapshot (REAL/DEMO/MOCK/SYNTHETIC). Optional
   * for backward compatibility, but a caller presenting output to a human
   * should always set it — analysis never guesses whether data is live.
   */
  dataMode?: DataMode;
  quote: PriceQuote;
  candles: Record<string, Candle[]>;
  fundamentals: FundamentalObservation[];
  macro: MacroPrint[];
  centralBank?: CentralBankState[];
  geopolitics: GeopoliticalEvent[];
  intermarket: IntermarketSeries[];
  sentiment: SentimentObservation[];
  liquidity?: LiquidityObservation;
  relativeValue: RelativeValueObservation[];
  events: CalendarEvent[];
  costs: TransactionCostSchedule;
  account?: AccountState;
  historicalStats?: HistoricalTradeStats;
  impliedVolatility?: { value: number; source: DataSourceRef };
  orderFlow?: OrderFlowObservation;
}

export interface OrderFlowObservation {
  delta?: number;
  cumulativeDelta?: number;
  bidVolume?: number;
  askVolume?: number;
  imbalance?: number;
  source: DataSourceRef;
  notes?: string;
}
