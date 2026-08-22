import { describe, expect, it } from "vitest";
import {
  CachedMarketDataProvider,
  CompositeMarketDataProvider,
  MarketDataIntegrityError,
  ValidatingMarketDataProvider,
} from "../src/index.js";
import type { Candle } from "../src/index.js";
import { AS_OF, generateCandles } from "./fixtures.js";

function fakeProvider(name: string, series: Candle[]): { name: string; calls: number; fetchCandles: (symbol: string, timeframe: string, asOf: Date) => Promise<Candle[]> } {
  let calls = 0;
  return {
    name,
    get calls() {
      return calls;
    },
    async fetchCandles() {
      calls += 1;
      return series;
    },
  };
}

function validSeries(timeframe = "H1"): Candle[] {
  return generateCandles({
    timeframe,
    start: 100,
    bars: 10,
    intervalMs: 3_600_000,
    endTime: AS_OF,
    drift: 0.001,
    noise: 0.0005,
    seed: 5,
  });
}

describe("CompositeMarketDataProvider", () => {
  it("returns the first provider's data when it is non-empty", async () => {
    const primary = fakeProvider("primary", validSeries());
    const fallback = fakeProvider("fallback", validSeries());
    const composite = new CompositeMarketDataProvider([primary, fallback]);
    const result = await composite.fetchCandles("EURUSD", "H1", AS_OF);
    expect(result).toBe(await primary.fetchCandles("EURUSD", "H1", AS_OF));
    expect(fallback.calls).toBe(0);
  });

  it("falls through to the next provider when the first returns nothing", async () => {
    const empty = fakeProvider("empty", []);
    const fallback = fakeProvider("fallback", validSeries());
    const composite = new CompositeMarketDataProvider([empty, fallback]);
    const result = await composite.fetchCandles("EURUSD", "H1", AS_OF);
    expect(result.length).toBeGreaterThan(0);
  });

  it("returns an empty series when every provider is empty", async () => {
    const composite = new CompositeMarketDataProvider([fakeProvider("a", []), fakeProvider("b", [])]);
    expect(await composite.fetchCandles("EURUSD", "H1", AS_OF)).toEqual([]);
  });

  it("refuses to be built with zero providers", () => {
    expect(() => new CompositeMarketDataProvider([])).toThrow();
  });
});

describe("CachedMarketDataProvider", () => {
  it("does not re-invoke the inner provider for an identical (symbol, timeframe, asOf) fetch", async () => {
    const inner = fakeProvider("inner", validSeries());
    const cached = new CachedMarketDataProvider(inner);
    await cached.fetchCandles("EURUSD", "H1", AS_OF);
    await cached.fetchCandles("EURUSD", "H1", AS_OF);
    expect(inner.calls).toBe(1);
  });

  it("re-fetches when asOf differs, never serving a different asOf's bars as fresh", async () => {
    const inner = fakeProvider("inner", validSeries());
    const cached = new CachedMarketDataProvider(inner);
    await cached.fetchCandles("EURUSD", "H1", AS_OF);
    await cached.fetchCandles("EURUSD", "H1", new Date(AS_OF.getTime() + 60_000));
    expect(inner.calls).toBe(2);
  });
});

describe("ValidatingMarketDataProvider", () => {
  it("passes through a well-formed series", async () => {
    const inner = fakeProvider("inner", validSeries("H1"));
    const validating = new ValidatingMarketDataProvider(inner, "fx-eurusd");
    const result = await validating.fetchCandles("EURUSD", "H1", AS_OF);
    expect(result.length).toBe(10);
  });

  it("throws when the provider mislabels a bar's timeframe", async () => {
    const series = validSeries("H1");
    const last = series.at(-1);
    if (last) {
      last.timeframe = "M1";
    }
    const inner = fakeProvider("inner", series);
    const validating = new ValidatingMarketDataProvider(inner, "fx-eurusd");
    await expect(validating.fetchCandles("EURUSD", "H1", AS_OF)).rejects.toBeInstanceOf(MarketDataIntegrityError);
  });

  it("throws when the provider returns a bar dated after asOf", async () => {
    const series = validSeries("H1");
    const last = series.at(-1);
    if (last) {
      last.closeTime = new Date(AS_OF.getTime() + 60_000);
    }
    const inner = fakeProvider("inner", series);
    const validating = new ValidatingMarketDataProvider(inner, "fx-eurusd");
    await expect(validating.fetchCandles("EURUSD", "H1", AS_OF)).rejects.toBeInstanceOf(MarketDataIntegrityError);
  });
});
