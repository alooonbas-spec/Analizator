import {
  AssetClass,
  ContractType,
  DataMode,
  SourceRank,
  TimeHorizon,
  type Instrument,
  type MarketSnapshot,
  type Candle,
  type DataSourceRef,
} from "../src/index.js";

export const AS_OF = new Date("2026-08-21T14:00:00.000Z");

export function exchangeSource(timestamp = AS_OF): DataSourceRef {
  return {
    source: "TEST_EXCHANGE",
    rank: SourceRank.EXCHANGE,
    timestamp,
    reliability: 0.95,
    coverage: 1,
  };
}

export function officialSource(timestamp = AS_OF): DataSourceRef {
  return {
    source: "TEST_OFFICIAL",
    rank: SourceRank.OFFICIAL_PRIMARY,
    timestamp,
    reliability: 0.98,
    coverage: 0.9,
  };
}

export function bankSource(timestamp = AS_OF): DataSourceRef {
  return {
    source: "TEST_CENTRAL_BANK",
    rank: SourceRank.CENTRAL_BANK,
    timestamp,
    reliability: 0.99,
    coverage: 1,
  };
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateCandles(input: {
  timeframe: string;
  start: number;
  bars: number;
  intervalMs: number;
  endTime: Date;
  drift: number;
  noise: number;
  seed: number;
  volume?: number;
  pullbackBars?: number;
}): Candle[] {
  const rng = mulberry32(input.seed);
  const candles: Candle[] = [];
  let price = input.start;
  const startTime = new Date(input.endTime.getTime() - input.bars * input.intervalMs);
  for (let i = 0; i < input.bars; i += 1) {
    const cycle = i % 10;
    const inWavePullback = cycle >= 7;
    const inTailPullback = input.pullbackBars !== undefined && i >= input.bars - input.pullbackBars;
    const drift = inTailPullback || inWavePullback ? -Math.abs(input.drift) * 0.7 : input.drift;
    const shock = (rng() - 0.5) * 2 * input.noise * price;
    const open = price;
    const close = Math.max(0.0001, open * (1 + drift) + shock);
    const high = Math.max(open, close) * (1 + rng() * input.noise);
    const low = Math.min(open, close) * (1 - rng() * input.noise);
    const openTime = new Date(startTime.getTime() + i * input.intervalMs);
    const closeTime = new Date(openTime.getTime() + input.intervalMs);
    candles.push({
      timeframe: input.timeframe,
      openTime,
      closeTime,
      open,
      high,
      low,
      close,
      volume: input.volume,
      source: exchangeSource(closeTime),
    });
    price = close;
  }
  return candles;
}

export function stackCandles(start: number, seed: number, end = AS_OF, pullbackOnH4 = false): Record<string, Candle[]> {
  const raw = {
    D1: generateCandles({
      timeframe: "D1",
      start,
      bars: 80,
      intervalMs: 86_400_000,
      endTime: end,
      drift: 0.004,
      noise: 0.0015,
      seed,
      volume: 10_000,
    }),
    H4: generateCandles({
      timeframe: "H4",
      start,
      bars: 80,
      intervalMs: 14_400_000,
      endTime: end,
      drift: 0.0012,
      noise: 0.0008,
      seed: seed + 1,
      volume: 2_000,
      pullbackBars: pullbackOnH4 ? 8 : undefined,
    }),
    H1: generateCandles({
      timeframe: "H1",
      start,
      bars: 80,
      intervalMs: 3_600_000,
      endTime: end,
      drift: 0.0005,
      noise: 0.0004,
      seed: seed + 2,
      volume: 800,
    }),
    M15: generateCandles({
      timeframe: "M15",
      start,
      bars: 80,
      intervalMs: 900_000,
      endTime: end,
      drift: 0.0002,
      noise: 0.0002,
      seed: seed + 3,
      volume: 300,
    }),
    M5: generateCandles({
      timeframe: "M5",
      start,
      bars: 80,
      intervalMs: 300_000,
      endTime: end,
      drift: 0.0001,
      noise: 0.00015,
      seed: seed + 4,
      volume: 120,
    }),
    M1: generateCandles({
      timeframe: "M1",
      start,
      bars: 80,
      intervalMs: 60_000,
      endTime: end,
      drift: 0.00005,
      noise: 0.00008,
      seed: seed + 5,
      volume: 40,
    }),
  };
  const anchor = raw.D1[raw.D1.length - 1]?.close;
  if (anchor === undefined || anchor <= 0) {
    return raw;
  }
  return {
    D1: raw.D1,
    H4: alignToPrice(raw.H4, anchor),
    H1: alignToPrice(raw.H1, anchor),
    M15: alignToPrice(raw.M15, anchor),
    M5: alignToPrice(raw.M5, anchor),
    M1: alignToPrice(raw.M1, anchor),
  };
}

function alignToPrice(candles: Candle[], targetClose: number): Candle[] {
  const last = candles[candles.length - 1];
  if (!last || last.close <= 0) {
    return candles;
  }
  const scale = targetClose / last.close;
  return candles.map((c) => ({
    ...c,
    open: c.open * scale,
    high: c.high * scale,
    low: c.low * scale,
    close: c.close * scale,
  }));
}

export function instrument(partial: Partial<Instrument> & Pick<Instrument, "id" | "symbol" | "name" | "assetClass">): Instrument {
  return {
    currency: "USD",
    quoteCurrency: "USD",
    contractType: ContractType.SPOT,
    tickSize: 0.0001,
    pointValue: 1,
    lotSize: 1,
    commission: 0.00001,
    spread: 0.00008,
    liquidity: 80,
    ...partial,
  };
}

export function baseSnapshot(input: {
  instrument: Instrument;
  startPrice: number;
  seed: number;
  bullish: boolean;
}): MarketSnapshot {
  const candles = stackCandles(input.startPrice, input.seed, AS_OF, true);
  const htfLast = candles.D1?.[candles.D1.length - 1];
  const last = htfLast ?? candles.M1?.[candles.M1.length - 1];
  const price = last?.close ?? input.startPrice;
  const sign = input.bullish ? 1 : -1;
  const halfSpread = input.instrument.spread / 2;
  return {
    asOf: AS_OF,
    instrument: { ...input.instrument },
    dataMode: DataMode.DEMO,
    quote: {
      price,
      bid: Math.max(input.instrument.tickSize, price - halfSpread),
      ask: price + halfSpread,
      timestamp: AS_OF,
      source: exchangeSource(),
    },
    candles,
    fundamentals: [],
    macro: [],
    geopolitics: [],
    intermarket: [],
    sentiment: [],
    relativeValue: [
      {
        pair: input.instrument.symbol,
        kind: "RELATIVE_STRENGTH",
        value: 0.4 * sign,
        source: officialSource(),
      },
    ],
    events: [],
    costs: {
      spread: input.instrument.spread,
      commission: input.instrument.commission,
      slippage: input.instrument.spread * 0.25,
      currency: input.instrument.quoteCurrency,
    },
    account: {
      equity: 100_000,
      currency: input.instrument.quoteCurrency,
      riskPerTrade: 0.01,
    },
    liquidity: {
      liquidityScore: 72,
      spread: input.instrument.spread,
      volume: 50_000,
      source: exchangeSource(),
    },
  };
}

/** Slow-moving fields are dated from the first HTF bar so replay does not treat a persistent rate as unknown until the terminal asOf. Quote, tape, and event prints keep their own timestamps. */
export function stampSlow(snapshot: MarketSnapshot): MarketSnapshot {
  const since = snapshot.candles.D1?.[0]?.closeTime ?? snapshot.asOf;
  const restamp = (ref: DataSourceRef): DataSourceRef => ({ ...ref, timestamp: since });
  snapshot.fundamentals = snapshot.fundamentals.map((item) => ({ ...item, source: restamp(item.source) }));
  snapshot.centralBank = snapshot.centralBank?.map((item) => ({ ...item, source: restamp(item.source) }));
  snapshot.intermarket = snapshot.intermarket.map((item) => ({ ...item, source: restamp(item.source) }));
  snapshot.sentiment = snapshot.sentiment.map((item) => ({ ...item, source: restamp(item.source) }));
  snapshot.relativeValue = snapshot.relativeValue.map((item) => ({ ...item, source: restamp(item.source) }));
  return snapshot;
}

export const gbpnzd: Instrument = instrument({
  id: "fx-gbpnzd",
  symbol: "GBPNZD",
  name: "Pound vs Kiwi",
  assetClass: AssetClass.FOREX,
  currency: "GBP",
  quoteCurrency: "NZD",
  baseSymbol: "GBP",
  quoteSymbol: "NZD",
  country: "GB",
  session: "London",
  tradingHours: {
    timezone: "Europe/London",
    sessions: [
      { name: "London", open: "08:00", close: "16:30" },
      { name: "New York overlap", open: "13:00", close: "16:30" },
    ],
  },
  tickSize: 0.0001,
  pointValue: 1,
  spread: 0.00012,
});

export const btcusd: Instrument = instrument({
  id: "crypto-btcusd",
  symbol: "BTCUSD",
  name: "Bitcoin",
  assetClass: AssetClass.CRYPTO,
  currency: "BTC",
  quoteCurrency: "USD",
  venue: "crypto-exchange",
  tickSize: 0.01,
  spread: 8,
});

export const xauusd: Instrument = instrument({
  id: "cmdty-xauusd",
  symbol: "XAUUSD",
  name: "Spot Gold",
  assetClass: AssetClass.COMMODITY,
  sector: "metals",
  currency: "XAU",
  quoteCurrency: "USD",
  tickSize: 0.01,
  spread: 0.15,
});

export const aapl: Instrument = instrument({
  id: "eq-aapl",
  symbol: "AAPL",
  name: "Apple Inc.",
  assetClass: AssetClass.EQUITY,
  sector: "technology",
  country: "US",
  currency: "USD",
  quoteCurrency: "USD",
  exchange: "NASDAQ",
  tickSize: 0.01,
  spread: 0.01,
  contractType: ContractType.CASH,
});

export const us10y: Instrument = instrument({
  id: "bond-us10y",
  symbol: "US10Y",
  name: "US 10 Year Yield",
  assetClass: AssetClass.BOND,
  country: "US",
  currency: "USD",
  quoteCurrency: "USD",
  tickSize: 0.001,
  spread: 0.005,
  contractType: ContractType.CASH,
});

export function forexSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: gbpnzd, startPrice: 2.1, seed: 11, bullish: true });
  snap.fundamentals = [
    {
      name: "interest rates",
      value: 0.85,
      unit: "pp differential",
      directionHint: 0.7,
      timeHorizon: TimeHorizon.MEDIUM,
      source: bankSource(),
      notes: "GBP policy path above NZD",
    },
    {
      name: "central banks",
      value: 1,
      directionHint: 0.6,
      timeHorizon: TimeHorizon.MEDIUM,
      source: bankSource(),
    },
    {
      name: "inflation",
      value: 0.3,
      directionHint: 0.35,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
  ];
  snap.macro = [
    {
      name: "UK CPI",
      actual: 3.1,
      forecast: 2.8,
      previous: 2.9,
      importance: 80,
      direction: 0.4,
      marketExpectation: "sticky services inflation",
      expectedPersistence: 0.6,
      timestamp: new Date(AS_OF.getTime() - 2 * 86_400_000),
      source: officialSource(new Date(AS_OF.getTime() - 2 * 86_400_000)),
    },
  ];
  snap.centralBank = [
    {
      institution: "BoE",
      policyRate: 4.75,
      expectedFutureRate: 4.9,
      qeQtStance: "QT",
      forwardGuidance: "restrictive for longer relative to RBNZ",
      source: bankSource(),
    },
    {
      institution: "RBNZ",
      policyRate: 4.25,
      expectedFutureRate: 3.75,
      qeQtStance: "NEUTRAL",
      forwardGuidance: "easing bias",
      source: bankSource(),
    },
  ];
  snap.intermarket = [
    {
      name: "GBP",
      peer: "rate differentials",
      currentCorrelation: 0.55,
      historicalCorrelation: 0.48,
      timeframe: "D1",
      stability: 0.7,
      source: officialSource(),
    },
  ];
  snap.sentiment = [
    {
      name: "speculative positioning",
      value: 62,
      scaleMin: 0,
      scaleMax: 100,
      source: officialSource(),
    },
  ];
  snap.events = [
    {
      name: "RBNZ speech",
      category: "central bank",
      timestamp: new Date(AS_OF.getTime() + 5 * 86_400_000),
      importance: 60,
      source: bankSource(),
    },
  ];
  const px = snap.quote.price;
  snap.liquidity = {
    liquidityScore: snap.liquidity?.liquidityScore ?? 72,
    spread: snap.instrument.spread,
    volume: snap.liquidity?.volume,
    source: exchangeSource(),
    zones: [
      { price: px * 0.985, score: 70, label: "equal lows" },
      { price: px * 1.012, score: 68, label: "equal highs" },
    ],
    volumeProfile: [
      { price: px * 0.99, volume: 1_200 },
      { price: px, volume: 4_800 },
      { price: px * 1.008, volume: 900 },
    ],
  };
  return stampSlow(snap);
}

export function cryptoSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: btcusd, startPrice: 60_000, seed: 21, bullish: true });
  snap.fundamentals = [
    {
      name: "stablecoin liquidity",
      value: 1.2e11,
      directionHint: 0.45,
      timeHorizon: TimeHorizon.SHORT,
      source: exchangeSource(),
    },
    {
      name: "BTC dominance",
      value: 54,
      directionHint: 0.2,
      timeHorizon: TimeHorizon.SHORT,
      source: exchangeSource(),
    },
    {
      name: "funding",
      value: 0.01,
      directionHint: -0.15,
      timeHorizon: TimeHorizon.IMMEDIATE,
      source: exchangeSource(),
    },
  ];
  snap.sentiment = [
    {
      name: "funding",
      value: 0.01,
      scaleMin: -0.1,
      scaleMax: 0.1,
      source: exchangeSource(),
    },
    {
      name: "ETF flows",
      value: 80,
      scaleMin: -100,
      scaleMax: 100,
      source: officialSource(),
    },
  ];
  snap.liquidity = {
    liquidityScore: 78,
    openInterest: 12_000,
    volume: 1_500_000,
    spread: 8,
    source: exchangeSource(),
  };
  snap.costs = { ...snap.costs, funding: 0.01, exchangeFees: 4 };
  snap.orderFlow = {
    imbalance: 0.22,
    delta: 120,
    source: exchangeSource(),
    notes: "synthetic tape fields for tests — not a live book",
  };
  return stampSlow(snap);
}

export function commoditySnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: xauusd, startPrice: 2400, seed: 31, bullish: true });
  snap.fundamentals = [
    {
      name: "real yields",
      value: 1.6,
      directionHint: 0.5,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
      notes: "falling real yields support gold via opportunity-cost channel",
    },
    {
      name: "USD",
      value: 98,
      directionHint: 0.35,
      timeHorizon: TimeHorizon.SHORT,
      source: officialSource(),
    },
    {
      name: "inventories",
      value: 0,
      directionHint: 0.1,
      timeHorizon: TimeHorizon.SHORT,
      source: officialSource(),
    },
  ];
  snap.geopolitics = [
    {
      name: "shipping disruption",
      mechanism: "safe-haven bid into bullion via risk-off capital flow, not a mechanical BUY rule",
      affectedCountries: ["US"],
      affectedIndustries: ["metals"],
      affectedCurrencies: ["USD"],
      affectedCommodities: ["XAU"],
      affectedCompanies: [],
      riskSentimentImpact: 0.3,
      capitalFlowImpact: 0.4,
      importance: 55,
      timestamp: AS_OF,
      source: officialSource(),
    },
  ];
  snap.intermarket = [
    {
      name: "XAU",
      peer: "USD",
      currentCorrelation: -0.62,
      historicalCorrelation: -0.5,
      timeframe: "D1",
      stability: 0.65,
      source: officialSource(),
    },
  ];
  return stampSlow(snap);
}

export function equitySnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: aapl, startPrice: 190, seed: 41, bullish: true });
  snap.fundamentals = [
    {
      name: "earnings",
      value: 1.65,
      unit: "EPS surprise %",
      directionHint: 0.55,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "guidance",
      value: 1,
      directionHint: 0.4,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "valuation",
      value: 28,
      directionHint: -0.1,
      timeHorizon: TimeHorizon.LONG,
      source: officialSource(),
    },
  ];
  snap.events = [
    {
      name: "earnings",
      category: "corporate",
      timestamp: new Date(AS_OF.getTime() + 20 * 86_400_000),
      importance: 90,
      source: officialSource(),
    },
  ];
  snap.sentiment = [
    {
      name: "put/call",
      value: 0.7,
      scaleMin: 0.3,
      scaleMax: 1.5,
      source: officialSource(),
    },
  ];
  return stampSlow(snap);
}

export function bondSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: us10y, startPrice: 4.2, seed: 51, bullish: false });
  snap.fundamentals = [
    {
      name: "inflation",
      value: 2.6,
      directionHint: -0.4,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
      notes: "disinflation reduces term premium pressure on yields (price up / yield down depending on quoting)",
    },
    {
      name: "growth",
      value: 1.4,
      directionHint: -0.25,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "central bank",
      value: 5.25,
      directionHint: -0.3,
      timeHorizon: TimeHorizon.MEDIUM,
      source: bankSource(),
    },
  ];
  snap.centralBank = [
    {
      institution: "Fed",
      policyRate: 5.25,
      expectedFutureRate: 4.5,
      qeQtStance: "QT",
      forwardGuidance: "cuts priced; current funds rate is not a sufficient signal",
      source: bankSource(),
    },
  ];
  snap.macro = [
    {
      name: "CPI",
      actual: 2.5,
      forecast: 2.6,
      previous: 2.7,
      importance: 90,
      direction: -0.3,
      expectedPersistence: 0.5,
      timestamp: new Date(AS_OF.getTime() - 86_400_000),
      source: officialSource(new Date(AS_OF.getTime() - 86_400_000)),
    },
  ];
  return stampSlow(snap);
}

export const spx: Instrument = instrument({
  id: "idx-spx",
  symbol: "SPX",
  name: "S&P 500",
  assetClass: AssetClass.INDEX,
  country: "US",
  currency: "USD",
  quoteCurrency: "USD",
  tickSize: 0.01,
  spread: 0.25,
  contractType: ContractType.CASH,
});

export const spy: Instrument = instrument({
  id: "etf-spy",
  symbol: "SPY",
  name: "SPDR S&P 500 ETF",
  assetClass: AssetClass.ETF,
  sector: "index",
  country: "US",
  currency: "USD",
  quoteCurrency: "USD",
  exchange: "NYSE",
  tickSize: 0.01,
  spread: 0.01,
  contractType: ContractType.ETF,
});

export function indexSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: spx, startPrice: 5200, seed: 61, bullish: true });
  snap.fundamentals = [
    {
      name: "earnings",
      value: 1.08,
      directionHint: 0.35,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "rates",
      value: 4.2,
      directionHint: -0.1,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "constituents",
      value: 1,
      directionHint: 0.2,
      timeHorizon: TimeHorizon.SHORT,
      source: officialSource(),
    },
  ];
  snap.sentiment = [
    {
      name: "VIX",
      value: 16,
      scaleMin: 10,
      scaleMax: 40,
      source: officialSource(),
    },
  ];
  return stampSlow(snap);
}

export function etfSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: spy, startPrice: 520, seed: 71, bullish: true });
  snap.fundamentals = [
    {
      name: "flows",
      value: 1.2e9,
      directionHint: 0.3,
      timeHorizon: TimeHorizon.SHORT,
      source: officialSource(),
    },
    {
      name: "underlying basket",
      value: 1,
      directionHint: 0.25,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "premium/discount",
      value: 0.02,
      directionHint: 0.05,
      timeHorizon: TimeHorizon.IMMEDIATE,
      source: exchangeSource(),
    },
  ];
  snap.liquidity = {
    liquidityScore: 88,
    spread: 0.01,
    volume: 80_000_000,
    source: exchangeSource(),
  };
  return stampSlow(snap);
}

export const eurusd: Instrument = instrument({
  id: "fx-eurusd",
  symbol: "EURUSD",
  name: "Euro vs US Dollar",
  assetClass: AssetClass.FOREX,
  currency: "EUR",
  quoteCurrency: "USD",
  baseSymbol: "EUR",
  quoteSymbol: "USD",
  country: "EU",
  session: "London",
  tickSize: 0.0001,
  pointValue: 1,
  spread: 0.00008,
});

export const ethusd: Instrument = instrument({
  id: "crypto-ethusd",
  symbol: "ETHUSD",
  name: "Ether",
  assetClass: AssetClass.CRYPTO,
  currency: "ETH",
  quoteCurrency: "USD",
  venue: "crypto-exchange",
  tickSize: 0.01,
  spread: 0.5,
});

export function eurusdSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: eurusd, startPrice: 1.08, seed: 111, bullish: true });
  snap.fundamentals = [
    {
      name: "interest rates",
      value: 0.5,
      unit: "pp differential",
      directionHint: 0.3,
      timeHorizon: TimeHorizon.MEDIUM,
      source: bankSource(),
      notes: "EUR policy path narrowing versus USD",
    },
    {
      name: "central banks",
      value: 1,
      directionHint: 0.25,
      timeHorizon: TimeHorizon.MEDIUM,
      source: bankSource(),
    },
    {
      name: "inflation",
      value: 2.4,
      directionHint: 0.15,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
  ];
  snap.macro = [
    {
      name: "Eurozone HICP",
      actual: 2.4,
      forecast: 2.5,
      previous: 2.6,
      importance: 75,
      direction: -0.2,
      marketExpectation: "disinflation continuing toward target",
      expectedPersistence: 0.5,
      timestamp: new Date(AS_OF.getTime() - 3 * 86_400_000),
      source: officialSource(new Date(AS_OF.getTime() - 3 * 86_400_000)),
    },
  ];
  snap.centralBank = [
    {
      institution: "ECB",
      policyRate: 3.5,
      expectedFutureRate: 3.25,
      qeQtStance: "NEUTRAL",
      forwardGuidance: "data-dependent, gradual easing bias",
      source: bankSource(),
    },
    {
      institution: "Fed",
      policyRate: 5.25,
      expectedFutureRate: 4.75,
      qeQtStance: "QT",
      forwardGuidance: "restrictive; expected future path vs ECB matters more than the spot funds rate",
      source: bankSource(),
    },
  ];
  snap.intermarket = [
    {
      name: "EUR",
      peer: "rate differentials",
      currentCorrelation: 0.42,
      historicalCorrelation: 0.38,
      timeframe: "D1",
      stability: 0.55,
      source: officialSource(),
    },
  ];
  snap.sentiment = [
    {
      name: "speculative positioning",
      value: 54,
      scaleMin: 0,
      scaleMax: 100,
      source: officialSource(),
    },
  ];
  snap.events = [
    {
      name: "ECB press conference",
      category: "central bank",
      timestamp: new Date(AS_OF.getTime() + 4 * 86_400_000),
      importance: 65,
      source: bankSource(),
    },
  ];
  return stampSlow(snap);
}

export function ethusdSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: ethusd, startPrice: 3_200, seed: 121, bullish: true });
  snap.fundamentals = [
    {
      name: "on-chain metrics",
      value: 0.024,
      unit: "staking yield",
      directionHint: 0.2,
      timeHorizon: TimeHorizon.SHORT,
      source: exchangeSource(),
    },
    {
      name: "ETF flows",
      value: 45,
      directionHint: 0.3,
      timeHorizon: TimeHorizon.SHORT,
      source: officialSource(),
    },
    {
      name: "funding",
      value: 0.008,
      directionHint: -0.1,
      timeHorizon: TimeHorizon.IMMEDIATE,
      source: exchangeSource(),
    },
  ];
  snap.sentiment = [
    {
      name: "funding",
      value: 0.008,
      scaleMin: -0.1,
      scaleMax: 0.1,
      source: exchangeSource(),
    },
    {
      name: "ETF flows",
      value: 45,
      scaleMin: -100,
      scaleMax: 100,
      source: officialSource(),
    },
  ];
  snap.liquidity = {
    liquidityScore: 70,
    openInterest: 5_400,
    volume: 620_000,
    spread: 0.5,
    source: exchangeSource(),
  };
  snap.costs = { ...snap.costs, funding: 0.008, exchangeFees: 1.5 };
  snap.orderFlow = {
    imbalance: 0.14,
    delta: 65,
    source: exchangeSource(),
    notes: "synthetic tape fields for tests — not a live book",
  };
  return stampSlow(snap);
}

export const usdjpy: Instrument = instrument({
  id: "fx-usdjpy",
  symbol: "USDJPY",
  name: "Dollar vs Yen",
  assetClass: AssetClass.FOREX,
  currency: "USD",
  quoteCurrency: "JPY",
  baseSymbol: "USD",
  quoteSymbol: "JPY",
  country: "US",
  session: "Tokyo",
  tradingHours: {
    timezone: "Asia/Tokyo",
    sessions: [{ name: "Tokyo", open: "09:00", close: "15:00" }],
  },
  tickSize: 0.001,
  pointValue: 1,
  spread: 0.012,
});

export const usoil: Instrument = instrument({
  id: "cmdty-usoil",
  symbol: "USOIL",
  name: "WTI Crude",
  assetClass: AssetClass.COMMODITY,
  sector: "energy",
  currency: "USD",
  quoteCurrency: "USD",
  tickSize: 0.01,
  spread: 0.04,
});

export const nvda: Instrument = instrument({
  id: "eq-nvda",
  symbol: "NVDA",
  name: "NVIDIA Corp.",
  assetClass: AssetClass.EQUITY,
  sector: "semiconductors",
  country: "US",
  currency: "USD",
  quoteCurrency: "USD",
  exchange: "NASDAQ",
  tickSize: 0.01,
  spread: 0.02,
  contractType: ContractType.CASH,
});

export function usdjpySnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: usdjpy, startPrice: 145, seed: 81, bullish: true });
  snap.fundamentals = [
    {
      name: "interest rates",
      value: 4.5,
      unit: "pp differential",
      directionHint: 0.55,
      timeHorizon: TimeHorizon.MEDIUM,
      source: bankSource(),
      notes: "USD policy path still above JPY; current BoJ rate is not a sufficient USDJPY signal",
    },
    {
      name: "central banks",
      value: 1,
      directionHint: 0.45,
      timeHorizon: TimeHorizon.MEDIUM,
      source: bankSource(),
    },
    {
      name: "inflation",
      value: 2.4,
      directionHint: 0.2,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
  ];
  snap.centralBank = [
    {
      institution: "Fed",
      policyRate: 5.25,
      expectedFutureRate: 4.75,
      qeQtStance: "QT",
      forwardGuidance: "restrictive; expected future path vs BoJ matters more than the spot funds rate",
      source: bankSource(),
    },
    {
      institution: "BoJ",
      policyRate: 0.5,
      expectedFutureRate: 0.75,
      qeQtStance: "QE",
      forwardGuidance: "gradual normalization, still far below Fed",
      source: bankSource(),
    },
  ];
  snap.intermarket = [
    {
      name: "USDJPY",
      peer: "US10Y",
      currentCorrelation: 0.58,
      historicalCorrelation: 0.5,
      timeframe: "D1",
      stability: 0.6,
      source: officialSource(),
    },
  ];
  snap.sentiment = [
    {
      name: "speculative positioning",
      value: 58,
      scaleMin: 0,
      scaleMax: 100,
      source: officialSource(),
    },
  ];
  return stampSlow(snap);
}

export function usoilSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: usoil, startPrice: 78, seed: 91, bullish: true });
  snap.fundamentals = [
    {
      name: "inventories",
      value: -2.1,
      unit: "mbbl surprise",
      directionHint: 0.4,
      timeHorizon: TimeHorizon.SHORT,
      source: officialSource(),
    },
    {
      name: "production",
      value: 13.2,
      directionHint: -0.1,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "USD",
      value: 98,
      directionHint: -0.15,
      timeHorizon: TimeHorizon.SHORT,
      source: officialSource(),
    },
  ];
  snap.events = [
    {
      name: "EIA inventory",
      category: "inventory report",
      timestamp: new Date(AS_OF.getTime() + 2 * 86_400_000),
      importance: 70,
      source: officialSource(),
    },
  ];
  snap.intermarket = [
    {
      name: "WTI",
      peer: "USD",
      currentCorrelation: -0.4,
      historicalCorrelation: -0.35,
      timeframe: "D1",
      stability: 0.5,
      source: officialSource(),
    },
  ];
  return stampSlow(snap);
}

export function nvdaSnapshot(): MarketSnapshot {
  const snap = baseSnapshot({ instrument: nvda, startPrice: 120, seed: 101, bullish: true });
  snap.fundamentals = [
    {
      name: "earnings",
      value: 2.1,
      unit: "EPS surprise %",
      directionHint: 0.6,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "guidance",
      value: 1,
      directionHint: 0.5,
      timeHorizon: TimeHorizon.MEDIUM,
      source: officialSource(),
    },
    {
      name: "sector",
      value: 1,
      directionHint: 0.35,
      timeHorizon: TimeHorizon.SHORT,
      source: officialSource(),
    },
  ];
  snap.events = [
    {
      name: "earnings",
      category: "corporate",
      timestamp: new Date(AS_OF.getTime() + 25 * 86_400_000),
      importance: 90,
      source: officialSource(),
    },
  ];
  snap.sentiment = [
    {
      name: "put/call",
      value: 0.55,
      scaleMin: 0.3,
      scaleMax: 1.5,
      source: officialSource(),
    },
  ];
  return stampSlow(snap);
}

export const FIXTURE_SNAPSHOTS = {
  gbpnzd: forexSnapshot,
  eurusd: eurusdSnapshot,
  usdjpy: usdjpySnapshot,
  btcusd: cryptoSnapshot,
  ethusd: ethusdSnapshot,
  xauusd: commoditySnapshot,
  usoil: usoilSnapshot,
  aapl: equitySnapshot,
  nvda: nvdaSnapshot,
  us10y: bondSnapshot,
  spx: indexSnapshot,
  spy: etfSnapshot,
} as const;

export type FixtureName = keyof typeof FIXTURE_SNAPSHOTS;
