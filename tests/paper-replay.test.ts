import { describe, expect, it } from "vitest";
import { ReplayPaperTrader, TradeDecision, formatPaperReplay } from "../src/index.js";
import { exchangeSource } from "./fixtures.js";
import type { Candle, PaperScenario } from "../src/index.js";

function bar(day: string, open: number, high: number, low: number, close: number): Candle {
  const closeTime = new Date(`${day}T14:00:00.000Z`);
  return {
    timeframe: "D1",
    openTime: new Date(closeTime.getTime() - 86_400_000),
    closeTime,
    open,
    high,
    low,
    close,
    source: exchangeSource(closeTime),
  };
}

describe("ReplayPaperTrader", () => {
  const series = [
    bar("2026-01-01", 100, 101, 99.5, 100.2),
    bar("2026-01-02", 100.4, 101, 97.5, 98),
    bar("2026-01-03", 98.1, 99, 97, 97.5),
  ];

  it("does not invent a fill for NO_TRADE or a last-bar decision", () => {
    const trader = new ReplayPaperTrader();
    const skipped = trader.run(series, [
      {
        asOf: series[0]!.closeTime,
        decision: TradeDecision.NO_TRADE,
        stop: 99,
        targets: [110],
        symbol: "TEST",
      },
    ]);
    expect(skipped.trades[0]?.status).toBe("SKIPPED");
    expect(skipped.notes.join(" ")).toMatch(/no mid/);

    const lastBar = trader.run(series, [
      {
        asOf: series[2]!.closeTime,
        decision: TradeDecision.LONG,
        stop: 90,
        targets: [120],
        symbol: "TEST",
      },
    ]);
    expect(lastBar.trades[0]?.status).toBe("SKIPPED");
    expect(lastBar.trades[0]?.reason).toMatch(/no subsequent bar/);
  });

  it("exits at a supplied extreme when the next bar pierces the stop", () => {
    const scenario: PaperScenario = {
      asOf: series[0]!.closeTime,
      decision: TradeDecision.LONG,
      stop: 99,
      targets: [110],
      symbol: "TEST",
    };
    const result = new ReplayPaperTrader().run(series, [scenario]);
    const trade = result.trades[0];
    expect(trade?.status).toBe("CLOSED");
    expect(trade?.entryPrice).toBe(100.4);
    expect(trade?.exitPrice).toBe(97.5);
    expect(formatPaperReplay(result)).toMatch(/supplied extreme/);
  });
});
