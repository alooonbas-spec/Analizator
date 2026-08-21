import type { Candle } from "../types/market.js";
import type { MarketDataProvider } from "../interfaces/execution.js";

/**
 * Returns only series that were registered. Missing keys yield an empty
 * array — the provider does not synthesize OHLC.
 */
export class RegistryCandleProvider implements MarketDataProvider {
  readonly name = "registry";
  private readonly bars = new Map<string, Candle[]>();

  register(symbol: string, timeframe: string, candles: readonly Candle[]): void {
    this.bars.set(key(symbol, timeframe), [...candles]);
  }

  async fetchCandles(symbol: string, timeframe: string, asOf: Date): Promise<Candle[]> {
    const series = this.bars.get(key(symbol, timeframe));
    if (!series) {
      return [];
    }
    return series.filter((c) => c.closeTime.getTime() <= asOf.getTime());
  }
}

function key(symbol: string, timeframe: string): string {
  return `${symbol}::${timeframe}`;
}
