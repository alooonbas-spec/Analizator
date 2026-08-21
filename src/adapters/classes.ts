import { FactorKey } from "../types/enums.js";
import type { FactorWeightMap, Instrument, InstrumentProfile } from "../types/index.js";
import { AssetClass, FactorTier } from "../types/enums.js";
import { applyRegimeTilt, normalizeWeights, type AssetClassAdapter, type RelativeValueFrame, type WeightingContext } from "./types.js";

function drivers(
  instrumentId: string,
  assetClass: AssetClass,
  primary: Array<[string, string]>,
  secondary: Array<[string, string]>,
  tertiary: Array<[string, string]>,
  adapter: AssetClassAdapter,
  instrument: Instrument,
): InstrumentProfile {
  return {
    instrumentId,
    assetClass,
    primaryDrivers: primary.map(([name, description]) => ({ name, description, tier: FactorTier.PRIMARY })),
    secondaryDrivers: secondary.map(([name, description]) => ({ name, description, tier: FactorTier.SECONDARY })),
    tertiaryDrivers: tertiary.map(([name, description]) => ({ name, description, tier: FactorTier.TERTIARY })),
    relativeValueFrame: adapter.relativeValueFrame(instrument).description,
    relevantFundamentals: adapter.relevantFundamentals(),
    relevantEvents: adapter.relevantEvents(),
    relevantIntermarket: adapter.relevantIntermarket(),
    relevantSentiment: adapter.relevantSentiment(),
    relevantRiskFactors: adapter.relevantRiskFactors(),
    relevantExecutionMetrics: adapter.relevantExecutionMetrics(),
    criticalData: adapter.criticalData(),
  };
}

function baseWeights(overrides: Partial<FactorWeightMap>): FactorWeightMap {
  const weights: FactorWeightMap = {
    [FactorKey.FUNDAMENTAL]: 0.08,
    [FactorKey.MACRO]: 0.08,
    [FactorKey.RELATIVE_STRENGTH]: 0.08,
    [FactorKey.INTERMARKET]: 0.08,
    [FactorKey.GEOPOLITICAL]: 0.08,
    [FactorKey.SENTIMENT]: 0.08,
    [FactorKey.REGIME]: 0.08,
    [FactorKey.STRUCTURE]: 0.1,
    [FactorKey.MOMENTUM]: 0.08,
    [FactorKey.LIQUIDITY]: 0.08,
    [FactorKey.VOLATILITY]: 0.08,
    [FactorKey.EVENT_RISK]: 0.1,
    ...overrides,
  };
  return normalizeWeights(weights);
}

export class ForexAdapter implements AssetClassAdapter {
  readonly assetClass = AssetClass.FOREX;

  relevantFundamentals(): readonly string[] {
    return [
      "currency differential",
      "central banks",
      "interest rates",
      "inflation",
      "employment",
      "GDP",
      "trade",
      "risk sentiment",
    ];
  }

  relevantEvents(): readonly string[] {
    return ["central bank decision", "CPI", "NFP / employment", "GDP", "PMI", "trade balance", "elections"];
  }

  relevantIntermarket(): readonly string[] {
    return ["USD", "rate differentials", "government yields", "risk sentiment", "equities", "commodities"];
  }

  relevantSentiment(): readonly string[] {
    return ["risk-on / risk-off", "speculative positioning", "COT", "implied vol"];
  }

  relevantRiskFactors(): readonly string[] {
    return ["policy surprise", "liquidity gaps", "session spread", "event clustering"];
  }

  relevantExecutionMetrics(): readonly string[] {
    return ["spread", "swap", "session liquidity", "slippage"];
  }

  criticalData(): readonly string[] {
    return ["quote", "higher-timeframe candles", "costs"];
  }

  relativeValueFrame(instrument: Instrument): RelativeValueFrame {
    const base = instrument.baseSymbol ?? instrument.currency;
    const quote = instrument.quoteSymbol ?? instrument.quoteCurrency;
    return {
      description: `BASE ${base} vs QUOTE ${quote}`,
      legs: [base, quote],
    };
  }

  defaultWeights(context: WeightingContext): FactorWeightMap {
    return applyRegimeTilt(
      baseWeights({
        [FactorKey.MACRO]: 0.16,
        [FactorKey.FUNDAMENTAL]: 0.14,
        [FactorKey.RELATIVE_STRENGTH]: 0.12,
        [FactorKey.INTERMARKET]: 0.1,
        [FactorKey.STRUCTURE]: 0.1,
        [FactorKey.EVENT_RISK]: 0.1,
        [FactorKey.GEOPOLITICAL]: 0.08,
        [FactorKey.SENTIMENT]: 0.06,
        [FactorKey.LIQUIDITY]: 0.05,
        [FactorKey.VOLATILITY]: 0.05,
        [FactorKey.REGIME]: 0.02,
        [FactorKey.MOMENTUM]: 0.02,
      }),
      context.regime,
    );
  }

  profile(instrument: Instrument): InstrumentProfile {
    return drivers(
      instrument.id,
      this.assetClass,
      [
        ["central banks", "Policy rate and expected future path for each currency"],
        ["interest-rate differential", "Current and expected carry between base and quote"],
        ["inflation", "Relative inflation impulse into real rates"],
      ],
      [
        ["employment", "Labor-market tightness feeding policy"],
        ["GDP / growth", "Relative growth impulse"],
        ["trade", "Current-account and terms-of-trade flow"],
      ],
      [
        ["risk sentiment", "Funding-currency vs risk-currency behavior"],
        ["positioning", "Crowded carry or speculative extremes"],
      ],
      this,
      instrument,
    );
  }
}

export class CryptoAdapter implements AssetClassAdapter {
  readonly assetClass = AssetClass.CRYPTO;

  relevantFundamentals(): readonly string[] {
    return [
      "BTC dominance",
      "stablecoin liquidity",
      "ETF flows",
      "funding",
      "open interest",
      "on-chain metrics",
      "exchange flows",
      "regulation",
      "risk sentiment",
      "liquidity",
    ];
  }

  relevantEvents(): readonly string[] {
    return ["ETF decision", "token unlock", "regulatory action", "exchange incident", "macro liquidity event"];
  }

  relevantIntermarket(): readonly string[] {
    return ["BTC", "ETH", "total crypto market", "USD liquidity", "risk assets", "real yields"];
  }

  relevantSentiment(): readonly string[] {
    return ["funding", "open interest", "fear / greed", "ETF flows", "social sentiment"];
  }

  relevantRiskFactors(): readonly string[] {
    return ["funding squeeze", "exchange outage", "unlock supply", "regulatory gap", "weekend liquidity"];
  }

  relevantExecutionMetrics(): readonly string[] {
    return ["spread", "funding", "exchange fees", "slippage", "open interest"];
  }

  criticalData(): readonly string[] {
    return ["quote", "higher-timeframe candles", "costs"];
  }

  relativeValueFrame(instrument: Instrument): RelativeValueFrame {
    return {
      description: `${instrument.symbol} vs BTC / ETH / total market / stablecoin liquidity`,
      legs: [instrument.symbol, "BTC", "ETH", "STABLECOIN_LIQ"],
    };
  }

  defaultWeights(context: WeightingContext): FactorWeightMap {
    return applyRegimeTilt(
      baseWeights({
        [FactorKey.LIQUIDITY]: 0.16,
        [FactorKey.RELATIVE_STRENGTH]: 0.14,
        [FactorKey.SENTIMENT]: 0.14,
        [FactorKey.STRUCTURE]: 0.12,
        [FactorKey.VOLATILITY]: 0.1,
        [FactorKey.EVENT_RISK]: 0.08,
        [FactorKey.MACRO]: 0.08,
        [FactorKey.INTERMARKET]: 0.08,
        [FactorKey.GEOPOLITICAL]: 0.04,
        [FactorKey.FUNDAMENTAL]: 0.04,
        [FactorKey.REGIME]: 0.01,
        [FactorKey.MOMENTUM]: 0.01,
      }),
      context.regime,
    );
  }

  profile(instrument: Instrument): InstrumentProfile {
    return drivers(
      instrument.id,
      this.assetClass,
      [
        ["liquidity", "Stablecoin supply, exchange depth, and ETF/flow liquidity"],
        ["BTC beta", "Asset behavior versus bitcoin as the crypto risk factor"],
        ["funding / OI", "Perpetual positioning and crowded leverage"],
      ],
      [
        ["regulation", "Enforcement and listing/ETF path"],
        ["on-chain", "Transfer, holder, and exchange-flow metrics when provided"],
        ["macro liquidity", "USD liquidity and risk-asset beta"],
      ],
      [
        ["social sentiment", "Crowd mood; never used as a factual confirmation"],
        ["token supply events", "Unlocks and issuance when dated"],
      ],
      this,
      instrument,
    );
  }
}

export class CommodityAdapter implements AssetClassAdapter {
  readonly assetClass = AssetClass.COMMODITY;

  relevantFundamentals(): readonly string[] {
    return ["supply", "demand", "inventories", "production", "exports", "weather", "seasonality", "geopolitics", "USD", "real yields"];
  }

  relevantEvents(): readonly string[] {
    return ["inventory report", "OPEC / producer decision", "weather shock", "shipping disruption", "USD / FOMC"];
  }

  relevantIntermarket(): readonly string[] {
    return ["USD", "real yields", "substitutes", "energy complex", "FX of producers/consumers"];
  }

  relevantSentiment(): readonly string[] {
    return ["managed-money positioning", "COT", "inventory surprise", "risk-on demand"];
  }

  relevantRiskFactors(): readonly string[] {
    return ["storage / contango", "geopolitical supply cut", "USD spike", "roll cost"];
  }

  relevantExecutionMetrics(): readonly string[] {
    return ["spread", "roll / swap", "session liquidity", "slippage"];
  }

  criticalData(): readonly string[] {
    return ["quote", "higher-timeframe candles", "costs"];
  }

  relativeValueFrame(instrument: Instrument): RelativeValueFrame {
    return {
      description: `${instrument.symbol} vs USD / real yields / substitutes`,
      legs: [instrument.symbol, "USD", "REAL_YIELD", "SUBSTITUTE"],
    };
  }

  defaultWeights(context: WeightingContext): FactorWeightMap {
    return applyRegimeTilt(
      baseWeights({
        [FactorKey.FUNDAMENTAL]: 0.18,
        [FactorKey.GEOPOLITICAL]: 0.12,
        [FactorKey.INTERMARKET]: 0.12,
        [FactorKey.MACRO]: 0.1,
        [FactorKey.STRUCTURE]: 0.1,
        [FactorKey.EVENT_RISK]: 0.1,
        [FactorKey.RELATIVE_STRENGTH]: 0.08,
        [FactorKey.LIQUIDITY]: 0.06,
        [FactorKey.VOLATILITY]: 0.06,
        [FactorKey.SENTIMENT]: 0.05,
        [FactorKey.REGIME]: 0.02,
        [FactorKey.MOMENTUM]: 0.01,
      }),
      context.regime,
    );
  }

  profile(instrument: Instrument): InstrumentProfile {
    return drivers(
      instrument.id,
      this.assetClass,
      [
        ["supply / demand", "Physical balance, production, and consumption"],
        ["inventories", "Visible stocks and surprise versus consensus"],
        ["USD / real yields", "Opportunity-cost and dollar-pricing channel"],
      ],
      [
        ["geopolitics", "Export restrictions, shipping, and producer stability"],
        ["weather / seasonality", "Growing-season or heating/cooling demand"],
        ["substitutes", "Cross-commodity replacement"],
      ],
      [
        ["positioning", "Managed-money crowding"],
        ["roll structure", "Curve shape as a carrying-cost signal"],
      ],
      this,
      instrument,
    );
  }
}

export class EquityAdapter implements AssetClassAdapter {
  readonly assetClass = AssetClass.EQUITY;

  relevantFundamentals(): readonly string[] {
    return ["earnings", "revenue", "EPS", "guidance", "valuation", "sector", "rates", "index", "flows", "buybacks", "insider activity", "macro"];
  }

  relevantEvents(): readonly string[] {
    return ["earnings", "guidance", "product / corporate action", "sector regulation", "FOMC / rates"];
  }

  relevantIntermarket(): readonly string[] {
    return ["sector vs index", "US10Y / real yields", "credit spreads", "USD", "peer basket"];
  }

  relevantSentiment(): readonly string[] {
    return ["put/call", "fund flows", "short interest", "analyst revisions", "risk sentiment"];
  }

  relevantRiskFactors(): readonly string[] {
    return ["earnings gap", "guidance miss", "rate shock", "liquidity at open/close", "borrow"];
  }

  relevantExecutionMetrics(): readonly string[] {
    return ["spread", "borrow cost", "commission", "adv participation", "slippage"];
  }

  criticalData(): readonly string[] {
    return ["quote", "higher-timeframe candles", "costs"];
  }

  relativeValueFrame(instrument: Instrument): RelativeValueFrame {
    return {
      description: `${instrument.symbol} vs sector vs index`,
      legs: [instrument.symbol, instrument.sector ?? "SECTOR", "INDEX"],
    };
  }

  defaultWeights(context: WeightingContext): FactorWeightMap {
    return applyRegimeTilt(
      baseWeights({
        [FactorKey.FUNDAMENTAL]: 0.2,
        [FactorKey.MACRO]: 0.12,
        [FactorKey.RELATIVE_STRENGTH]: 0.12,
        [FactorKey.STRUCTURE]: 0.1,
        [FactorKey.SENTIMENT]: 0.08,
        [FactorKey.EVENT_RISK]: 0.1,
        [FactorKey.INTERMARKET]: 0.08,
        [FactorKey.LIQUIDITY]: 0.06,
        [FactorKey.VOLATILITY]: 0.06,
        [FactorKey.GEOPOLITICAL]: 0.05,
        [FactorKey.REGIME]: 0.02,
        [FactorKey.MOMENTUM]: 0.01,
      }),
      context.regime,
    );
  }

  profile(instrument: Instrument): InstrumentProfile {
    return drivers(
      instrument.id,
      this.assetClass,
      [
        ["earnings / guidance", "Reported results versus expectations and forward commentary"],
        ["valuation", "Price versus cash-flow / earnings when provided"],
        ["sector / index", "Single-name versus cohort beta"],
      ],
      [
        ["rates", "Discount-rate channel into growth duration"],
        ["flows / buybacks", "Demand from funds and corporate repurchase"],
        ["macro", "Growth and inflation impulse into the business"],
      ],
      [
        ["insider activity", "Filing-based, never rumor-based"],
        ["credit", "Balance-sheet and spread stress"],
      ],
      this,
      instrument,
    );
  }
}

export class BondAdapter implements AssetClassAdapter {
  readonly assetClass = AssetClass.BOND;

  relevantFundamentals(): readonly string[] {
    return [
      "central bank",
      "inflation",
      "growth",
      "employment",
      "yield curve",
      "real yields",
      "term premium",
      "credit risk",
      "fiscal policy",
      "auction results",
    ];
  }

  relevantEvents(): readonly string[] {
    return ["FOMC / central bank", "CPI", "employment", "auction", "fiscal announcement", "credit rating"];
  }

  relevantIntermarket(): readonly string[] {
    return ["policy rate vs bond yield", "real yields", "equities", "credit", "USD", "breakevens"];
  }

  relevantSentiment(): readonly string[] {
    return ["positioning", "auction tails", "curve steepener/flattener", "safe-haven demand"];
  }

  relevantRiskFactors(): readonly string[] {
    return ["duration", "auction failure", "inflation surprise", "fiscal supply", "credit event"];
  }

  relevantExecutionMetrics(): readonly string[] {
    return ["spread", "roll-down", "financing cost", "liquidity"];
  }

  criticalData(): readonly string[] {
    return ["quote", "higher-timeframe candles", "costs"];
  }

  relativeValueFrame(instrument: Instrument): RelativeValueFrame {
    return {
      description: `${instrument.symbol} yield vs alternative yield`,
      legs: [instrument.symbol, "POLICY_RATE", "PEER_YIELD"],
    };
  }

  defaultWeights(context: WeightingContext): FactorWeightMap {
    return applyRegimeTilt(
      baseWeights({
        [FactorKey.MACRO]: 0.2,
        [FactorKey.FUNDAMENTAL]: 0.16,
        [FactorKey.INTERMARKET]: 0.12,
        [FactorKey.RELATIVE_STRENGTH]: 0.1,
        [FactorKey.EVENT_RISK]: 0.1,
        [FactorKey.STRUCTURE]: 0.08,
        [FactorKey.GEOPOLITICAL]: 0.06,
        [FactorKey.SENTIMENT]: 0.06,
        [FactorKey.LIQUIDITY]: 0.05,
        [FactorKey.VOLATILITY]: 0.04,
        [FactorKey.REGIME]: 0.02,
        [FactorKey.MOMENTUM]: 0.01,
      }),
      context.regime,
    );
  }

  profile(instrument: Instrument): InstrumentProfile {
    return drivers(
      instrument.id,
      this.assetClass,
      [
        ["inflation vs policy", "Current inflation versus the expected policy path"],
        ["growth / employment", "Activity data that shift the reaction function"],
        ["yield curve / term premium", "Compensation for duration beyond the funds rate"],
      ],
      [
        ["fiscal / auctions", "Net supply and auction demand"],
        ["credit risk", "Sovereign or issuer spread versus benchmark"],
        ["real yields", "Nominal yield minus inflation expectations"],
      ],
      [
        ["safe-haven flows", "Risk-off bid into duration"],
        ["foreign official demand", "When disclosed"],
      ],
      this,
      instrument,
    );
  }
}

export class IndexAdapter implements AssetClassAdapter {
  readonly assetClass = AssetClass.INDEX;

  relevantFundamentals(): readonly string[] {
    return ["constituents", "sector rotation", "earnings", "rates", "macro", "risk sentiment", "flows"];
  }

  relevantEvents(): readonly string[] {
    return ["FOMC", "CPI", "earnings season", "rebalance", "geopolitical shock"];
  }

  relevantIntermarket(): readonly string[] {
    return ["US10Y", "credit", "USD", "VIX", "sector leadership", "breadth"];
  }

  relevantSentiment(): readonly string[] {
    return ["VIX", "put/call", "fund flows", "risk-on / risk-off"];
  }

  relevantRiskFactors(): readonly string[] {
    return ["gap risk", "vol regime shift", "liquidity at cash open", "event clustering"];
  }

  relevantExecutionMetrics(): readonly string[] {
    return ["spread", "basis / fair value", "session liquidity", "slippage"];
  }

  criticalData(): readonly string[] {
    return ["quote", "higher-timeframe candles", "costs"];
  }

  relativeValueFrame(instrument: Instrument): RelativeValueFrame {
    return {
      description: `${instrument.symbol} vs rates / credit / peer indices`,
      legs: [instrument.symbol, "RATES", "CREDIT", "PEER_INDEX"],
    };
  }

  defaultWeights(context: WeightingContext): FactorWeightMap {
    return applyRegimeTilt(
      baseWeights({
        [FactorKey.MACRO]: 0.16,
        [FactorKey.SENTIMENT]: 0.12,
        [FactorKey.INTERMARKET]: 0.12,
        [FactorKey.FUNDAMENTAL]: 0.12,
        [FactorKey.STRUCTURE]: 0.1,
        [FactorKey.EVENT_RISK]: 0.1,
        [FactorKey.RELATIVE_STRENGTH]: 0.08,
        [FactorKey.VOLATILITY]: 0.08,
        [FactorKey.LIQUIDITY]: 0.06,
        [FactorKey.GEOPOLITICAL]: 0.04,
        [FactorKey.REGIME]: 0.01,
        [FactorKey.MOMENTUM]: 0.01,
      }),
      context.regime,
    );
  }

  profile(instrument: Instrument): InstrumentProfile {
    return drivers(
      instrument.id,
      this.assetClass,
      [
        ["earnings / constituents", "Index-level earnings impulse from members"],
        ["rates", "Discount-rate channel into duration-sensitive indices"],
        ["risk sentiment", "Vol and credit as risk-appetite gauges"],
      ],
      [
        ["sector rotation", "Leadership versus laggards"],
        ["macro", "Growth and inflation prints"],
        ["flows", "ETF and futures positioning when provided"],
      ],
      [
        ["breadth", "Participation behind the index move"],
        ["USD", "For internationally exposed indices"],
      ],
      this,
      instrument,
    );
  }
}

export class ETFAdapter implements AssetClassAdapter {
  readonly assetClass = AssetClass.ETF;

  relevantFundamentals(): readonly string[] {
    return ["underlying basket", "flows", "premium/discount", "rates", "sector / theme", "liquidity of constituents"];
  }

  relevantEvents(): readonly string[] {
    return ["creation/redemption stress", "underlying earnings", "rebalance", "macro prints"];
  }

  relevantIntermarket(): readonly string[] {
    return ["underlying index", "peer ETFs", "rates", "USD", "credit"];
  }

  relevantSentiment(): readonly string[] {
    return ["fund flows", "premium/discount", "risk sentiment"];
  }

  relevantRiskFactors(): readonly string[] {
    return ["tracking error", "liquidity of basket", "premium dislocation", "borrow"];
  }

  relevantExecutionMetrics(): readonly string[] {
    return ["spread", "premium/discount", "creation unit liquidity", "slippage"];
  }

  criticalData(): readonly string[] {
    return ["quote", "higher-timeframe candles", "costs"];
  }

  relativeValueFrame(instrument: Instrument): RelativeValueFrame {
    return {
      description: `${instrument.symbol} vs underlying / peer ETFs`,
      legs: [instrument.symbol, "UNDERLYING", "PEER_ETF"],
    };
  }

  defaultWeights(context: WeightingContext): FactorWeightMap {
    return applyRegimeTilt(
      baseWeights({
        [FactorKey.FUNDAMENTAL]: 0.14,
        [FactorKey.LIQUIDITY]: 0.14,
        [FactorKey.MACRO]: 0.12,
        [FactorKey.RELATIVE_STRENGTH]: 0.12,
        [FactorKey.STRUCTURE]: 0.1,
        [FactorKey.EVENT_RISK]: 0.1,
        [FactorKey.INTERMARKET]: 0.08,
        [FactorKey.SENTIMENT]: 0.08,
        [FactorKey.VOLATILITY]: 0.06,
        [FactorKey.GEOPOLITICAL]: 0.04,
        [FactorKey.REGIME]: 0.01,
        [FactorKey.MOMENTUM]: 0.01,
      }),
      context.regime,
    );
  }

  profile(instrument: Instrument): InstrumentProfile {
    return drivers(
      instrument.id,
      this.assetClass,
      [
        ["underlying", "The basket or index the ETF is designed to track"],
        ["flows", "Creation/redemption and fund-flow demand"],
        ["liquidity", "ETF spread versus basket liquidity"],
      ],
      [
        ["premium/discount", "Dislocation versus NAV when provided"],
        ["macro / rates", "Inherited from the underlying asset class"],
        ["peers", "Relative value versus similar products"],
      ],
      [
        ["tracking error", "Structural leakage"],
        ["borrow", "For short-side execution"],
      ],
      this,
      instrument,
    );
  }
}

export class OtherAdapter implements AssetClassAdapter {
  readonly assetClass = AssetClass.OTHER;

  relevantFundamentals(): readonly string[] {
    return ["instrument-specific drivers supplied in the snapshot"];
  }

  relevantEvents(): readonly string[] {
    return ["scheduled events supplied in the snapshot"];
  }

  relevantIntermarket(): readonly string[] {
    return ["linked markets supplied in the snapshot"];
  }

  relevantSentiment(): readonly string[] {
    return ["positioning and risk sentiment when provided"];
  }

  relevantRiskFactors(): readonly string[] {
    return ["liquidity", "event risk", "data quality"];
  }

  relevantExecutionMetrics(): readonly string[] {
    return ["spread", "commission", "slippage"];
  }

  criticalData(): readonly string[] {
    return ["quote", "higher-timeframe candles", "costs"];
  }

  relativeValueFrame(instrument: Instrument): RelativeValueFrame {
    return { description: `${instrument.symbol} versus supplied relative-value legs`, legs: [instrument.symbol] };
  }

  defaultWeights(context: WeightingContext): FactorWeightMap {
    return applyRegimeTilt(baseWeights({}), context.regime);
  }

  profile(instrument: Instrument): InstrumentProfile {
    return drivers(
      instrument.id,
      this.assetClass,
      [["supplied fundamentals", "Only drivers present in the snapshot"]],
      [["structure", "Price structure when candles exist"]],
      [["liquidity", "Tradability when quotes exist"]],
      this,
      instrument,
    );
  }
}
