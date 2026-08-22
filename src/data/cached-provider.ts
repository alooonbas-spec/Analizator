import { TtlCache } from "./cache.js";
import type { Candle } from "../types/market.js";
import type { MarketDataProvider } from "../interfaces/execution.js";

/**
 * Wraps a MarketDataProvider with a short-lived cache keyed on the exact
 * (symbol, timeframe, asOf) the caller asked for. This only avoids
 * redundant identical fetches within the TTL window — it never reuses a
 * cached series for a different asOf, so it cannot serve stale bars as if
 * they were fetched fresh.
 */
export class CachedMarketDataProvider implements MarketDataProvider {
  readonly name: string;
  private readonly cache: TtlCache;

  constructor(
    private readonly inner: MarketDataProvider,
    ttlMs?: number,
  ) {
    this.name = `cached(${inner.name})`;
    this.cache = ttlMs === undefined ? new TtlCache() : new TtlCache(ttlMs);
  }

  async fetchCandles(symbol: string, timeframe: string, asOf: Date): Promise<Candle[]> {
    const key = `${symbol}::${timeframe}::${asOf.getTime()}`;
    const cached = this.cache.get<Candle[]>(key);
    if (cached) {
      return cached;
    }
    const series = await this.inner.fetchCandles(symbol, timeframe, asOf);
    this.cache.set(key, series);
    return series;
  }
}
