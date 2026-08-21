import type { Candle } from "../types/market.js";
import type { AnalysisReport, TradeScenario } from "../types/analysis.js";

export interface MarketDataProvider {
  readonly name: string;
  fetchCandles(symbol: string, timeframe: string, asOf: Date): Promise<Candle[]>;
}

export interface PaperOrder {
  instrument: string;
  direction: "LONG" | "SHORT";
  quantity: number;
  scenario: TradeScenario;
  /** Required. The broker will not invent a last price or mid. */
  fillPrice?: number;
}

export interface PaperFill {
  order: PaperOrder;
  fillPrice: number;
  filledAt: Date;
  slippage: number;
  commission: number;
}

export interface PaperBroker {
  submit(order: PaperOrder): Promise<PaperFill>;
}

export interface BacktestBarSource {
  bars(symbol: string, timeframe: string): AsyncIterable<Candle>;
}

export interface BacktestResult {
  reports: AnalysisReport[];
  notes: string[];
  mix: { LONG: number; SHORT: number; NO_TRADE: number };
}

/**
 * Backtesting consumes historical snapshots supplied by the caller.
 * The engine never synthesizes prices, news, or probabilities.
 */
export async function* walkForward(
  source: BacktestBarSource,
  symbol: string,
  timeframe: string,
): AsyncGenerator<Candle> {
  for await (const bar of source.bars(symbol, timeframe)) {
    yield bar;
  }
}
