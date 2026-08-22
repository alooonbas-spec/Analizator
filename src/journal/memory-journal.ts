import { PerformanceEngine, PostTradeEngine, type ClosedTrade, type PerformanceSlice } from "../engines/performance.js";

export class InMemoryTradeJournal {
  private readonly trades: ClosedTrade[] = [];
  private readonly post = new PostTradeEngine();
  private readonly performanceEngine = new PerformanceEngine();

  record(trade: ClosedTrade): ClosedTrade {
    return this.post.record(trade, this.trades);
  }

  all(): readonly ClosedTrade[] {
    return this.trades;
  }

  summary(): PerformanceSlice {
    return this.performanceEngine.summarize(this.trades);
  }

  breakdown(): Record<string, PerformanceSlice[]> {
    return this.performanceEngine.breakdown(this.trades);
  }
}
