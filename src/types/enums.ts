export const AssetClass = {
  FOREX: "FOREX",
  CRYPTO: "CRYPTO",
  COMMODITY: "COMMODITY",
  EQUITY: "EQUITY",
  BOND: "BOND",
  INDEX: "INDEX",
  ETF: "ETF",
  OTHER: "OTHER",
} as const;
export type AssetClass = (typeof AssetClass)[keyof typeof AssetClass];

export const BiasDirection = {
  POSITIVE: "POSITIVE",
  NEGATIVE: "NEGATIVE",
  NEUTRAL: "NEUTRAL",
  MIXED: "MIXED",
} as const;
export type BiasDirection = (typeof BiasDirection)[keyof typeof BiasDirection];

export const Stance = {
  STRONG_LONG: "STRONG_LONG",
  LONG: "LONG",
  NEUTRAL: "NEUTRAL",
  SHORT: "SHORT",
  STRONG_SHORT: "STRONG_SHORT",
  NO_TRADE: "NO_TRADE",
} as const;
export type Stance = (typeof Stance)[keyof typeof Stance];

export const TradeDecision = {
  LONG: "LONG",
  SHORT: "SHORT",
  NO_TRADE: "NO_TRADE",
} as const;
export type TradeDecision = (typeof TradeDecision)[keyof typeof TradeDecision];

export const MarketRegime = {
  TREND_UP: "TREND_UP",
  TREND_DOWN: "TREND_DOWN",
  RANGE: "RANGE",
  ACCUMULATION: "ACCUMULATION",
  DISTRIBUTION: "DISTRIBUTION",
  BREAKOUT: "BREAKOUT",
  BREAKDOWN: "BREAKDOWN",
  TRANSITION: "TRANSITION",
  HIGH_VOLATILITY: "HIGH_VOLATILITY",
  LOW_VOLATILITY: "LOW_VOLATILITY",
  EVENT_DRIVEN: "EVENT_DRIVEN",
  UNCERTAIN: "UNCERTAIN",
} as const;
export type MarketRegime = (typeof MarketRegime)[keyof typeof MarketRegime];

export const BreakoutClass = {
  TRUE_BREAKOUT: "TRUE_BREAKOUT",
  FALSE_BREAKOUT: "FALSE_BREAKOUT",
  FAILED_BREAKOUT: "FAILED_BREAKOUT",
  BREAKOUT_RETEST: "BREAKOUT_RETEST",
  NO_BREAKOUT: "NO_BREAKOUT",
} as const;
export type BreakoutClass = (typeof BreakoutClass)[keyof typeof BreakoutClass];

export const VolatilityBucket = {
  LOW: "LOW",
  NORMAL: "NORMAL",
  HIGH: "HIGH",
  EXTREME: "EXTREME",
} as const;
export type VolatilityBucket = (typeof VolatilityBucket)[keyof typeof VolatilityBucket];

export const StrategyStyle = {
  SCALPING: "SCALPING",
  DAY_TRADING: "DAY_TRADING",
  SWING: "SWING",
  POSITIONAL: "POSITIONAL",
  INVESTING: "INVESTING",
} as const;
export type StrategyStyle = (typeof StrategyStyle)[keyof typeof StrategyStyle];

export const FactorTier = {
  PRIMARY: "PRIMARY",
  SECONDARY: "SECONDARY",
  TERTIARY: "TERTIARY",
} as const;
export type FactorTier = (typeof FactorTier)[keyof typeof FactorTier];

export const TimeHorizon = {
  IMMEDIATE: "IMMEDIATE",
  SHORT: "SHORT",
  MEDIUM: "MEDIUM",
  LONG: "LONG",
} as const;
export type TimeHorizon = (typeof TimeHorizon)[keyof typeof TimeHorizon];

export const TimeframeRole = {
  HIGHER: "HIGHER",
  MIDDLE: "MIDDLE",
  LOWER: "LOWER",
} as const;
export type TimeframeRole = (typeof TimeframeRole)[keyof typeof TimeframeRole];

export const DefaultTimeframe = {
  W1: "W1",
  D1: "D1",
  H4: "H4",
  H1: "H1",
  M15: "M15",
  M5: "M5",
  M1: "M1",
} as const;
export type TimeframeId = string;

export const SourceRank = {
  OFFICIAL_PRIMARY: 1,
  EXCHANGE: 2,
  CENTRAL_BANK: 3,
  GOVERNMENT_STATISTICS: 4,
  REGULATORY_FILING: 5,
  COMPANY_REPORT: 6,
  HIGH_QUALITY_DATA_PROVIDER: 7,
  REPUTABLE_FINANCIAL_MEDIA: 8,
  SECONDARY: 9,
  SOCIAL_MEDIA: 10,
} as const;
export type SourceRank = (typeof SourceRank)[keyof typeof SourceRank];

export const DataSufficiency = {
  SUFFICIENT: "SUFFICIENT",
  PARTIAL: "PARTIAL",
  INSUFFICIENT: "INSUFFICIENT",
} as const;
export type DataSufficiency = (typeof DataSufficiency)[keyof typeof DataSufficiency];

/**
 * Provenance of a whole snapshot. Declared by whatever built it (a fixture,
 * a future live provider) — the engine never infers this from price shape.
 * REAL: a live/broker/exchange feed. DEMO: synthetic data explicitly built
 * for demonstration (this repo's fixtures). MOCK: hand-authored stand-in
 * data for a specific test case. SYNTHETIC: programmatically generated,
 * not tied to a demonstration narrative (e.g. property-based test input).
 */
export const DataMode = {
  REAL: "REAL",
  DEMO: "DEMO",
  MOCK: "MOCK",
  SYNTHETIC: "SYNTHETIC",
} as const;
export type DataMode = (typeof DataMode)[keyof typeof DataMode];

export const RelativeValueKind = {
  RELATIVE_STRENGTH: "RELATIVE_STRENGTH",
  RELATIVE_WEAKNESS: "RELATIVE_WEAKNESS",
  DIVERGENCE: "DIVERGENCE",
  DISLOCATION: "DISLOCATION",
  ALIGNED: "ALIGNED",
  UNKNOWN: "UNKNOWN",
} as const;
export type RelativeValueKind = (typeof RelativeValueKind)[keyof typeof RelativeValueKind];

export const BehavioralModelId = {
  ACCUMULATION_EXPANSION: "ACCUMULATION_EXPANSION",
  ACCUMULATION_FALSE_BREAKOUT_TREND: "ACCUMULATION_FALSE_BREAKOUT_TREND",
  LIQUIDITY_SWEEP_REVERSAL: "LIQUIDITY_SWEEP_REVERSAL",
  BREAKOUT_RETEST_CONTINUATION: "BREAKOUT_RETEST_CONTINUATION",
  RANGE_BREAKOUT: "RANGE_BREAKOUT",
  RANGE_FAILED_BREAKOUT: "RANGE_FAILED_BREAKOUT",
  TREND_PULLBACK_CONTINUATION: "TREND_PULLBACK_CONTINUATION",
  TREND_EXHAUSTION_REVERSAL: "TREND_EXHAUSTION_REVERSAL",
  DISTRIBUTION_BREAKDOWN: "DISTRIBUTION_BREAKDOWN",
  PANIC_RECOVERY: "PANIC_RECOVERY",
  MOMENTUM_CONSOLIDATION: "MOMENTUM_CONSOLIDATION",
} as const;
export type BehavioralModelId = (typeof BehavioralModelId)[keyof typeof BehavioralModelId];

export const ScenarioKind = {
  BASE: "BASE",
  BULL: "BULL",
  BEAR: "BEAR",
  RISK: "RISK",
} as const;
export type ScenarioKind = (typeof ScenarioKind)[keyof typeof ScenarioKind];

export const CatalystWindow = {
  TODAY: "TODAY",
  NEXT_24H: "NEXT_24H",
  NEXT_7_DAYS: "NEXT_7_DAYS",
  NEXT_30_DAYS: "NEXT_30_DAYS",
} as const;
export type CatalystWindow = (typeof CatalystWindow)[keyof typeof CatalystWindow];

export const NoTradeReasonCode = {
  INSUFFICIENT_EDGE: "insufficient_edge",
  CONFLICTING_SIGNALS: "conflicting_signals",
  POOR_LIQUIDITY: "poor_liquidity",
  EXCESSIVE_SPREAD: "excessive_spread",
  EXCESSIVE_VOLATILITY: "excessive_volatility",
  EVENT_RISK: "event_risk",
  POOR_RR: "poor_rr",
  UNCERTAIN_REGIME: "uncertain_regime",
  WEAK_SETUP: "weak_setup",
  STALE_DATA: "stale_data",
  INSUFFICIENT_DATA: "insufficient_data",
  EXECUTION_RISK: "execution_risk",
  EDGE_LTE_COSTS: "edge_lte_costs",
  MISSING_TRIGGER: "missing_trigger",
  MISSING_CONTEXT: "missing_context",
} as const;
export type NoTradeReasonCode = (typeof NoTradeReasonCode)[keyof typeof NoTradeReasonCode];

export const StructureLabel = {
  HIGHER_HIGH: "HIGHER_HIGH",
  HIGHER_LOW: "HIGHER_LOW",
  LOWER_HIGH: "LOWER_HIGH",
  LOWER_LOW: "LOWER_LOW",
  EQUAL_HIGH: "EQUAL_HIGH",
  EQUAL_LOW: "EQUAL_LOW",
} as const;
export type StructureLabel = (typeof StructureLabel)[keyof typeof StructureLabel];

export const SwingKind = {
  HIGH: "HIGH",
  LOW: "LOW",
} as const;
export type SwingKind = (typeof SwingKind)[keyof typeof SwingKind];

export const ContractType = {
  SPOT: "SPOT",
  FUTURE: "FUTURE",
  OPTION: "OPTION",
  SWAP: "SWAP",
  CFD: "CFD",
  ETF: "ETF",
  CASH: "CASH",
  OTHER: "OTHER",
} as const;
export type ContractType = (typeof ContractType)[keyof typeof ContractType];

export const FactorKey = {
  FUNDAMENTAL: "fundamental",
  MACRO: "macro",
  RELATIVE_STRENGTH: "relativeStrength",
  INTERMARKET: "intermarket",
  GEOPOLITICAL: "geopolitical",
  SENTIMENT: "sentiment",
  REGIME: "regime",
  STRUCTURE: "structure",
  MOMENTUM: "momentum",
  LIQUIDITY: "liquidity",
  VOLATILITY: "volatility",
  EVENT_RISK: "eventRisk",
} as const;
export type FactorKey = (typeof FactorKey)[keyof typeof FactorKey];

export const ALL_FACTOR_KEYS: readonly FactorKey[] = Object.values(FactorKey);
