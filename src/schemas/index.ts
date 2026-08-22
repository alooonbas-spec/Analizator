import { z } from "zod";
import {
  AssetClass,
  BiasDirection,
  ContractType,
  DataMode,
  FactorTier,
  SourceRank,
  Stance,
  StrategyStyle,
  TimeHorizon,
  TradeDecision,
} from "../types/enums.js";

const finiteNumber = z.number().finite();
const nonNegative = finiteNumber.nonnegative();
const unitInterval = finiteNumber.min(0).max(100);

export const dataSourceRefSchema = z.object({
  source: z.string().min(1),
  rank: z.nativeEnum(SourceRank),
  timestamp: z.coerce.date(),
  reliability: z.number().min(0).max(1),
  coverage: z.number().min(0).max(1),
  url: z.string().url().optional(),
});

export const tradingHoursSchema = z.object({
  timezone: z.string().min(1),
  sessions: z.array(
    z.object({
      name: z.string().min(1),
      open: z.string().min(1),
      close: z.string().min(1),
    }),
  ),
});

export const instrumentSchema = z.object({
  id: z.string().min(1),
  symbol: z.string().min(1),
  name: z.string().min(1),
  assetClass: z.nativeEnum(AssetClass),
  sector: z.string().optional(),
  country: z.string().optional(),
  currency: z.string().min(1),
  quoteCurrency: z.string().min(1),
  exchange: z.string().optional(),
  venue: z.string().optional(),
  session: z.string().optional(),
  contractType: z.nativeEnum(ContractType),
  tickSize: z.number().positive(),
  pointValue: z.number().positive(),
  lotSize: z.number().positive(),
  margin: nonNegative.optional(),
  leverage: z.number().positive().optional(),
  commission: nonNegative,
  spread: nonNegative,
  liquidity: unitInterval.optional(),
  averageVolume: nonNegative.optional(),
  volatility: nonNegative.optional(),
  tradingHours: tradingHoursSchema.optional(),
  baseSymbol: z.string().optional(),
  quoteSymbol: z.string().optional(),
});

export const candleSchema = z.object({
  timeframe: z.string().min(1),
  openTime: z.coerce.date(),
  closeTime: z.coerce.date(),
  open: finiteNumber,
  high: finiteNumber,
  low: finiteNumber,
  close: finiteNumber,
  volume: nonNegative.optional(),
  source: dataSourceRefSchema,
}).superRefine((c, ctx) => {
  if (c.high < c.low) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "high must be >= low" });
  }
  if (c.closeTime.getTime() < c.openTime.getTime()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "closeTime must be >= openTime" });
  }
});

export const priceQuoteSchema = z.object({
  price: finiteNumber.positive(),
  bid: finiteNumber.positive().optional(),
  ask: finiteNumber.positive().optional(),
  timestamp: z.coerce.date(),
  source: dataSourceRefSchema,
});

export const fundamentalObservationSchema = z.object({
  name: z.string().min(1),
  value: finiteNumber,
  unit: z.string().optional(),
  directionHint: finiteNumber.min(-1).max(1).optional(),
  timeHorizon: z.nativeEnum(TimeHorizon),
  source: dataSourceRefSchema,
  notes: z.string().optional(),
});

export const macroPrintSchema = z.object({
  name: z.string().min(1),
  actual: finiteNumber.optional(),
  forecast: finiteNumber.optional(),
  previous: finiteNumber.optional(),
  surprise: finiteNumber.optional(),
  importance: unitInterval,
  direction: finiteNumber.min(-1).max(1).optional(),
  marketExpectation: z.string().optional(),
  expectedPersistence: z.number().min(0).max(1).optional(),
  timestamp: z.coerce.date(),
  source: dataSourceRefSchema,
});

export const centralBankStateSchema = z.object({
  institution: z.string().min(1),
  policyRate: finiteNumber.optional(),
  expectedFutureRate: finiteNumber.optional(),
  balanceSheet: finiteNumber.optional(),
  qeQtStance: z.enum(["QE", "QT", "NEUTRAL", "UNKNOWN"]).optional(),
  forwardGuidance: z.string().optional(),
  lastDecision: z.string().optional(),
  votingSplit: z.string().optional(),
  projections: z.string().optional(),
  source: dataSourceRefSchema,
});

export const geopoliticalEventSchema = z.object({
  name: z.string().min(1),
  mechanism: z.string().min(1),
  affectedCountries: z.array(z.string()),
  affectedIndustries: z.array(z.string()),
  affectedCurrencies: z.array(z.string()),
  affectedCommodities: z.array(z.string()),
  affectedCompanies: z.array(z.string()),
  riskSentimentImpact: finiteNumber.min(-1).max(1).optional(),
  supplyChainImpact: finiteNumber.min(-1).max(1).optional(),
  capitalFlowImpact: finiteNumber.min(-1).max(1).optional(),
  importance: unitInterval,
  timestamp: z.coerce.date(),
  source: dataSourceRefSchema,
});

export const intermarketSeriesSchema = z.object({
  name: z.string().min(1),
  peer: z.string().min(1),
  currentCorrelation: finiteNumber.min(-1).max(1).optional(),
  historicalCorrelation: finiteNumber.min(-1).max(1).optional(),
  regime: z.string().optional(),
  timeframe: z.string().min(1),
  stability: z.number().min(0).max(1).optional(),
  source: dataSourceRefSchema,
  returnsA: z.array(finiteNumber).optional(),
  returnsB: z.array(finiteNumber).optional(),
});

export const sentimentObservationSchema = z.object({
  name: z.string().min(1),
  value: finiteNumber,
  scaleMin: finiteNumber,
  scaleMax: finiteNumber,
  source: dataSourceRefSchema,
  notes: z.string().optional(),
});

export const liquidityObservationSchema = z.object({
  volume: nonNegative.optional(),
  volumeProfile: z.array(z.object({ price: finiteNumber, volume: nonNegative })).optional(),
  openInterest: nonNegative.optional(),
  bid: finiteNumber.optional(),
  ask: finiteNumber.optional(),
  spread: nonNegative.optional(),
  liquidityScore: unitInterval.optional(),
  zones: z.array(z.object({ price: finiteNumber, score: unitInterval, label: z.string() })).optional(),
  source: dataSourceRefSchema,
});

export const relativeValueObservationSchema = z.object({
  pair: z.string().min(1),
  kind: z.string().min(1),
  value: finiteNumber.min(-1).max(1),
  source: dataSourceRefSchema,
  notes: z.string().optional(),
});

export const calendarEventSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  timestamp: z.coerce.date(),
  importance: unitInterval,
  expectedImpact: z.string().optional(),
  historicalReaction: z.string().optional(),
  currentPositioning: z.string().optional(),
  source: dataSourceRefSchema,
});

export const transactionCostScheduleSchema = z.object({
  spread: nonNegative,
  commission: nonNegative,
  slippage: nonNegative,
  funding: finiteNumber.optional(),
  swap: finiteNumber.optional(),
  borrowCost: nonNegative.optional(),
  exchangeFees: nonNegative.optional(),
  financingCost: nonNegative.optional(),
  currency: z.string().min(1),
});

export const accountStateSchema = z.object({
  equity: z.number().positive(),
  currency: z.string().min(1),
  riskPerTrade: z.number().positive().max(0.2),
  usedMargin: nonNegative.optional(),
});

export const historicalTradeStatsSchema = z.object({
  sampleSize: z.number().int().nonnegative(),
  winRate: z.number().min(0).max(1).optional(),
  averageWinR: finiteNumber.optional(),
  averageLossR: finiteNumber.optional(),
  profitFactor: nonNegative.optional(),
  expectancyR: finiteNumber.optional(),
});

export const impliedVolatilitySchema = z.object({
  value: nonNegative,
  source: dataSourceRefSchema,
});

export const orderFlowObservationSchema = z.object({
  delta: finiteNumber.optional(),
  cumulativeDelta: finiteNumber.optional(),
  bidVolume: nonNegative.optional(),
  askVolume: nonNegative.optional(),
  imbalance: finiteNumber.min(-1).max(1).optional(),
  source: dataSourceRefSchema,
  notes: z.string().optional(),
});

export const marketSnapshotSchema = z.object({
  asOf: z.coerce.date(),
  instrument: instrumentSchema,
  dataMode: z.nativeEnum(DataMode).optional(),
  quote: priceQuoteSchema,
  candles: z.record(z.string(), z.array(candleSchema)),
  fundamentals: z.array(fundamentalObservationSchema),
  macro: z.array(macroPrintSchema),
  centralBank: z.array(centralBankStateSchema).optional(),
  geopolitics: z.array(geopoliticalEventSchema),
  intermarket: z.array(intermarketSeriesSchema),
  sentiment: z.array(sentimentObservationSchema),
  liquidity: liquidityObservationSchema.optional(),
  relativeValue: z.array(relativeValueObservationSchema),
  events: z.array(calendarEventSchema),
  costs: transactionCostScheduleSchema,
  account: accountStateSchema.optional(),
  historicalStats: historicalTradeStatsSchema.optional(),
  impliedVolatility: impliedVolatilitySchema.optional(),
  orderFlow: orderFlowObservationSchema.optional(),
});

export const timeframeSpecSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["HIGHER", "MIDDLE", "LOWER"]),
  milliseconds: z.number().positive(),
});

export const analysisOptionsSchema = z.object({
  timeframes: z.array(timeframeSpecSchema).optional(),
  tradingStyle: z.nativeEnum(StrategyStyle).optional(),
  asOf: z.coerce.date().optional(),
  allowPartialData: z.boolean().optional(),
  halt: z.boolean().optional(),
  haltReason: z.string().min(1).optional(),
  expectedInstrumentId: z.string().min(1).optional(),
});

export const instrumentDriverSchema = z.object({
  name: z.string().min(1),
  tier: z.nativeEnum(FactorTier),
  description: z.string().min(1),
});

export const stanceSchema = z.nativeEnum(Stance);
export const tradeDecisionSchema = z.nativeEnum(TradeDecision);
export const biasDirectionSchema = z.nativeEnum(BiasDirection);

export type InstrumentInput = z.infer<typeof instrumentSchema>;
export type MarketSnapshotInput = z.infer<typeof marketSnapshotSchema>;
