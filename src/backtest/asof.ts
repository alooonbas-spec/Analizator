import type { Candle, MarketSnapshot } from "../types/market.js";

/**
 * Point-in-time view of a snapshot. Candles after `asOf` are dropped.
 * The quote is the last closed bar on `quoteTimeframe` — never the
 * terminal snapshot quote, which would leak future prices.
 */
export function sliceSnapshotAsOf(snapshot: MarketSnapshot, asOf: Date, quoteTimeframe: string): MarketSnapshot {
  const asOfMs = asOf.getTime();
  const candles: Record<string, Candle[]> = {};
  for (const [tf, series] of Object.entries(snapshot.candles)) {
    candles[tf] = series.filter((c) => c.closeTime.getTime() <= asOfMs);
  }
  const series = candles[quoteTimeframe] ?? [];
  const last = series[series.length - 1];
  if (!last) {
    throw new Error(
      `no closed ${quoteTimeframe} bar at or before ${asOf.toISOString()} — refusing to reuse the terminal quote`,
    );
  }
  const half = snapshot.instrument.spread / 2;
  return {
    ...snapshot,
    asOf,
    candles,
    quote: {
      price: last.close,
      bid: Math.max(snapshot.instrument.tickSize, last.close - half),
      ask: last.close + half,
      timestamp: last.closeTime,
      source: { ...last.source, timestamp: last.closeTime },
    },
    fundamentals: snapshot.fundamentals.filter((item) => knownAt(item.source.timestamp, asOfMs)),
    macro: snapshot.macro.filter((item) => knownAt(item.timestamp, asOfMs)),
    centralBank: snapshot.centralBank?.filter((item) => knownAt(item.source.timestamp, asOfMs)),
    geopolitics: snapshot.geopolitics.filter((item) => knownAt(item.timestamp, asOfMs)),
    intermarket: snapshot.intermarket.filter((item) => knownAt(item.source.timestamp, asOfMs)),
    sentiment: snapshot.sentiment.filter((item) => knownAt(item.source.timestamp, asOfMs)),
    relativeValue: snapshot.relativeValue.filter((item) => knownAt(item.source.timestamp, asOfMs)),
    liquidity:
      snapshot.liquidity && knownAt(snapshot.liquidity.source.timestamp, asOfMs) ? snapshot.liquidity : undefined,
    impliedVolatility:
      snapshot.impliedVolatility && knownAt(snapshot.impliedVolatility.source.timestamp, asOfMs)
        ? snapshot.impliedVolatility
        : undefined,
    orderFlow:
      snapshot.orderFlow && knownAt(snapshot.orderFlow.source.timestamp, asOfMs) ? snapshot.orderFlow : undefined,
  };
}

function knownAt(timestamp: Date, asOfMs: number): boolean {
  return timestamp.getTime() <= asOfMs;
}
