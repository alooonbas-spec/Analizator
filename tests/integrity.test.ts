import { describe, expect, it } from "vitest";
import { MarketDataIntegrityError, UniversalAnalysisPipeline, assertSnapshotIntegrity } from "../src/index.js";
import { AS_OF, FIXTURE_SNAPSHOTS, forexSnapshot, cryptoSnapshot, eurusdSnapshot, ethusdSnapshot, gbpnzd } from "./fixtures.js";

describe("cross-instrument data isolation", () => {
  it("does not let EURUSD carry GBPNZD's price, candles, or fundamentals", () => {
    const gbp = forexSnapshot();
    const eur = eurusdSnapshot();
    expect(eur.instrument.id).not.toBe(gbp.instrument.id);
    expect(eur.quote.price).not.toBeCloseTo(gbp.quote.price, 0);
    expect(eur.candles.D1).not.toEqual(gbp.candles.D1);
    expect(eur.fundamentals.map((f) => f.notes).join(" ")).not.toContain("GBP policy path above NZD");
    expect(eur.macro.map((m) => m.name)).not.toContain("UK CPI");
  });

  it("does not let ETHUSD carry BTCUSD's price, candles, or fundamentals", () => {
    const btc = cryptoSnapshot();
    const eth = ethusdSnapshot();
    expect(eth.instrument.id).not.toBe(btc.instrument.id);
    expect(eth.quote.price).not.toBeCloseTo(btc.quote.price, -2);
    expect(eth.candles.D1).not.toEqual(btc.candles.D1);
    expect(eth.fundamentals.map((f) => f.name)).not.toEqual(btc.fundamentals.map((f) => f.name));
  });

  it("gives every bundled fixture a distinct quote price", () => {
    const prices = Object.entries(FIXTURE_SNAPSHOTS).map(([name, factory]) => [name, factory().quote.price] as const);
    const seen = new Map<number, string>();
    for (const [name, price] of prices) {
      const rounded = Number(price.toPrecision(4));
      const clash = seen.get(rounded);
      expect(clash, `${name} and ${clash} both quote ${rounded}`).toBeUndefined();
      seen.set(rounded, name);
    }
  });
});

describe("assertSnapshotIntegrity", () => {
  const engine = new UniversalAnalysisPipeline();

  it("passes a well-formed snapshot through without throwing", () => {
    expect(() => assertSnapshotIntegrity(forexSnapshot(), AS_OF)).not.toThrow();
  });

  it("throws when the snapshot's instrument does not match what the caller requested", () => {
    const snap = forexSnapshot();
    expect(() => assertSnapshotIntegrity(snap, AS_OF, "fx-eurusd")).toThrow(MarketDataIntegrityError);
    try {
      assertSnapshotIntegrity(snap, AS_OF, "fx-eurusd");
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MarketDataIntegrityError);
      const detail = (error as MarketDataIntegrityError).detail;
      expect(detail.requestedInstrumentId).toBe("fx-eurusd");
      expect(detail.receivedInstrumentId).toBe(gbpnzd.id);
    }
  });

  it("propagates MarketDataIntegrityError through engine.analyze() on an instrument mismatch", () => {
    const snap = forexSnapshot();
    expect(() => engine.analyze(snap, { asOf: AS_OF, expectedInstrumentId: "crypto-btcusd" })).toThrow(
      MarketDataIntegrityError,
    );
  });

  it("rejects a candle whose own timeframe field disagrees with the series it's filed under", () => {
    const snap = structuredClone(forexSnapshot());
    const last = snap.candles.H1?.at(-1);
    if (!last) {
      throw new Error("fixture missing H1 candles");
    }
    last.timeframe = "M1";
    expect(() => assertSnapshotIntegrity(snap, AS_OF)).toThrow(MarketDataIntegrityError);
    expect(() => engine.analyze(snap, { asOf: AS_OF })).toThrow(MarketDataIntegrityError);
  });

  it("rejects a non-chronological or duplicated candle timestamp", () => {
    const snap = structuredClone(forexSnapshot());
    const series = snap.candles.D1;
    const last = series?.at(-1);
    const secondLast = series?.at(-2);
    if (!last || !secondLast) {
      throw new Error("fixture missing D1 candles");
    }
    last.closeTime = new Date(secondLast.closeTime.getTime());
    expect(() => assertSnapshotIntegrity(snap, AS_OF)).toThrow(MarketDataIntegrityError);
  });

  it("rejects a candle dated after the analysis asOf (look-ahead leak)", () => {
    const snap = structuredClone(forexSnapshot());
    const series = snap.candles.M1;
    const last = series?.at(-1);
    if (!last) {
      throw new Error("fixture missing M1 candles");
    }
    last.closeTime = new Date(AS_OF.getTime() + 60_000);
    expect(() => assertSnapshotIntegrity(snap, AS_OF)).toThrow(MarketDataIntegrityError);
  });

  it("rejects two distinct timeframes that hold the identical OHLC series", () => {
    const snap = structuredClone(forexSnapshot());
    const d1 = snap.candles.D1;
    const h1 = snap.candles.H1;
    if (!d1 || !h1 || d1.length !== h1.length) {
      throw new Error("fixture D1/H1 length assumption changed");
    }
    snap.candles.H1 = d1.map((c) => ({ ...c, timeframe: "H1" }));
    expect(() => assertSnapshotIntegrity(snap, AS_OF)).toThrow(MarketDataIntegrityError);
  });
});
