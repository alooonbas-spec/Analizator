import type {
  BehavioralModelId,
  BiasDirection,
  BreakoutClass,
  DataMode,
  DataSufficiency,
  FactorKey,
  MarketRegime,
  NoTradeReasonCode,
  RelativeValueKind,
  ScenarioKind,
  Stance,
  StrategyStyle,
  StructureLabel,
  SwingKind,
  TimeHorizon,
  TradeDecision,
  VolatilityBucket,
} from "./enums.js";
import type { Instrument, InstrumentProfile, TimeframeSpec } from "./instrument.js";
import type { DataQualityReport, DataSourceRef } from "./market.js";

export interface FactorAssessment {
  name: string;
  direction: BiasDirection;
  strength: number;
  importance: number;
  confidence: number;
  timeHorizon: TimeHorizon;
  source: DataSourceRef;
  timestamp: Date;
  expectedImpact?: number;
  actualImpact?: number;
  notes: string[];
}

export interface EngineScore {
  engine: string;
  bull: number;
  bear: number;
  neutral: number;
  net: number;
  confidence: number;
  assessments: FactorAssessment[];
  missing: string[];
  sufficiency: DataSufficiency;
}

export type FactorWeightMap = Record<FactorKey, number>;

export interface SwingPoint {
  kind: SwingKind;
  price: number;
  time: Date;
  timeframe: string;
  index: number;
  strength: number;
  volume?: number;
}

export interface Extremum {
  price: number;
  time: Date;
  timeframe: string;
  strength: number;
  ageMs: number;
  touches: number;
  volume?: number;
  liquidityScore: number;
  broken: boolean;
  retested: boolean;
  label: "local" | "major" | "session" | "daily" | "weekly" | "equal_high" | "equal_low" | "liquidity_cluster";
}

export interface StructureSnapshot {
  timeframe: string;
  swings: SwingPoint[];
  labels: StructureLabel[];
  support: number[];
  resistance: number[];
  range?: { low: number; high: number };
  trendAligned: BiasDirection;
  lastSwingHigh?: SwingPoint;
  lastSwingLow?: SwingPoint;
}

export interface BreakoutAssessment {
  classification: BreakoutClass;
  level?: number;
  confidence: number;
  reasons: string[];
}

export interface BehavioralMatch {
  model: BehavioralModelId;
  matchScore: number;
  direction: BiasDirection;
  notes: string[];
}

export interface VolatilitySnapshot {
  atr?: number;
  realized?: number;
  implied?: number;
  rangeExpansion?: number;
  percentile?: number;
  bucket: VolatilityBucket;
  missing: string[];
}

export interface EntryChecklist {
  context: boolean;
  structure: boolean;
  setup: boolean;
  trigger: boolean;
  risk: boolean;
  notes: string[];
}

export interface TradeScenario {
  instrument: string;
  direction: TradeDecision;
  entryZone?: { low: number; high: number };
  invalidation?: number;
  stop?: number;
  target1?: number;
  target2?: number;
  target3?: number;
  riskReward?: number;
  timeHorizon: TimeHorizon;
  confidence: number;
  dominantFactors: string[];
  conflictingFactors: string[];
  catalysts: string[];
  risks: string[];
  reasoningSummary: string;
}

export interface NarrativeScenario {
  kind: ScenarioKind;
  trigger: string;
  expectedReaction: string;
  invalidation: string;
  timeHorizon: TimeHorizon;
  probability?: number;
  probabilityBasis?: string;
}

export interface ReasoningStep {
  fact: string;
  interpretation: string;
  transmission: string;
  marketImpact: string;
  technicalConfirmation: string;
  tradeScenario: string;
}

export interface NoTradeReason {
  code: NoTradeReasonCode;
  detail: string;
}

export interface WeightedScores {
  weights: FactorWeightMap;
  byFactor: Record<FactorKey, EngineScore>;
  bull: number;
  bear: number;
  neutral: number;
  net: number;
  confidence: number;
  stance: Stance;
}

export interface CostBreakdown {
  totalAbsolute: number;
  totalAsR?: number;
  components: Record<string, number>;
  edgeAfterCosts?: number;
  veto: boolean;
  vetoReason?: string;
}

export interface RiskPlan {
  equity?: number;
  riskFraction?: number;
  riskAmount?: number;
  stopDistance?: number;
  positionSize?: number;
  expectedLoss?: number;
  expectedReward?: number;
  tickValue?: number;
  kellyFraction?: number;
  notes: string[];
}

export interface SessionSnapshot {
  name: string;
  inSession?: boolean;
  notes: string[];
}

export interface DataGap {
  field: string;
  severity: "critical" | "optional";
  note: string;
}

export interface CompletenessReport {
  critical: DataGap[];
  optional: DataGap[];
  notes: string[];
}

export interface WaitCondition {
  gate: string;
  needed: string;
}

export interface OrderFlowReading {
  alignment: "POSITIVE" | "NEGATIVE" | "NEUTRAL" | "MISSING" | "INSUFFICIENT";
  signed?: number;
  notes: string[];
}

export interface AnalysisReport {
  instrument: Instrument;
  profile: InstrumentProfile;
  assetClass: Instrument["assetClass"];
  currentPrice: number;
  asOf: Date;
  /** Provenance of the snapshot this report was computed from. Undefined means the caller did not declare it. */
  dataMode?: DataMode;
  /** Label of the price source (DataSourceRef.source) the quote came from. */
  dataSource: string;
  sufficiency: DataSufficiency;
  marketRegime: MarketRegime;
  fundamentalBias: BiasDirection;
  technicalBias: BiasDirection;
  intermarketBias: BiasDirection;
  sentiment: BiasDirection;
  geopoliticalRisk: number;
  eventRisk: number;
  volatility: VolatilitySnapshot;
  liquidityScore?: number;
  liquidityLevels: number[];
  multiTimeframe: Record<string, StructureSnapshot>;
  keyExtremes: Extremum[];
  keyLevels: number[];
  breakout: BreakoutAssessment;
  behavioral: BehavioralMatch[];
  primaryScenario: TradeScenario;
  alternativeScenario: TradeScenario;
  invalidation?: number;
  entryZone?: { low: number; high: number };
  stop?: number;
  targets: number[];
  riskReward?: number;
  confidence: number;
  dominantFactors: string[];
  conflictingFactors: string[];
  noTradeConditions: NoTradeReason[];
  upcomingCatalysts: string[];
  decision: TradeDecision;
  stance: Stance;
  scores: WeightedScores;
  narratives: NarrativeScenario[];
  explanation: ReasoningStep[];
  entry: EntryChecklist;
  costs: CostBreakdown;
  risk: RiskPlan;
  strategyStyle: StrategyStyle;
  dataQuality: DataQualityReport[];
  timeframes: readonly TimeframeSpec[];
  relativeValue: RelativeValueKind;
  session: SessionSnapshot;
  completeness: CompletenessReport;
  waitConditions: WaitCondition[];
  orderFlow: OrderFlowReading;
  auditId: string;
  disclaimer: string;
}

export const ANALYSIS_DISCLAIMER =
  "Decision-support output only. Data may support a scenario; it does not assert that price will move in that direction, that a trade will be profitable, or that confidence is a probability of profit. Scenarios are invalidated by the stated invalidation level and by new information.";
