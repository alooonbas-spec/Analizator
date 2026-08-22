import { assertCandleSeriesIntegrity } from "./integrity.js";
import type { Candle } from "../types/market.js";
import type { MarketDataProvider } from "../interfaces/execution.js";

/**
 * Wraps a MarketDataProvider and runs the same integrity checks a
 * MarketSnapshot gets (chronological ordering, no duplicate timestamps,
 * no future-dated bars, no timeframe mislabeling) on every fetch, before
 * the result can reach a snapshot. A future real provider that returns
 * inconsistent data fails loud here instead of silently contaminating
 * whatever snapshot gets built from it.
 */
export class ValidatingMarketDataProvider implements MarketDataProvider {
  readonly name: string;

  constructor(
    private readonly inner: MarketDataProvider,
    private readonly instrumentId: string,
  ) {
    this.name = `validating(${inner.name})`;
  }

  async fetchCandles(symbol: string, timeframe: string, asOf: Date): Promise<Candle[]> {
    const series = await this.inner.fetchCandles(symbol, timeframe, asOf);
    assertCandleSeriesIntegrity(symbol, this.instrumentId, timeframe, series, asOf);
    return series;
  }
}
