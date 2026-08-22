import type { Candle } from "../types/market.js";
import type { MarketDataProvider } from "../interfaces/execution.js";

/**
 * Tries an ordered list of providers and returns the first non-empty
 * result. This is the seam a real integration plugs into later — a
 * broker feed, an exchange feed, a REST/WebSocket source, each behind the
 * same MarketDataProvider interface — without this engine ever needing
 * to know which one actually answered. Does not merge or invent bars
 * across providers; the first provider with data wins outright.
 */
export class CompositeMarketDataProvider implements MarketDataProvider {
  readonly name: string;

  constructor(private readonly providers: readonly MarketDataProvider[]) {
    if (providers.length === 0) {
      throw new Error("CompositeMarketDataProvider requires at least one provider");
    }
    this.name = `composite(${providers.map((p) => p.name).join(",")})`;
  }

  async fetchCandles(symbol: string, timeframe: string, asOf: Date): Promise<Candle[]> {
    for (const provider of this.providers) {
      const series = await provider.fetchCandles(symbol, timeframe, asOf);
      if (series.length > 0) {
        return series;
      }
    }
    return [];
  }
}
