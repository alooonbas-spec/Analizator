import { describe, expect, it } from "vitest";
import {
  AdapterRegistry,
  AssetClass,
  BondAdapter,
  CommodityAdapter,
  CryptoAdapter,
  EquityAdapter,
  ETFAdapter,
  ForexAdapter,
  IndexAdapter,
  OtherAdapter,
  FactorKey,
} from "../src/index.js";
import { gbpnzd, btcusd, xauusd, aapl, us10y, spx, spy, instrument } from "./fixtures.js";
import type { WeightingContext } from "../src/adapters/types.js";

const ctx = (assetClass: WeightingContext["assetClass"]): WeightingContext => ({
  assetClass,
  regime: "TREND_UP",
  eventRisk: 10,
});

describe("AssetClassAdapter", () => {
  const registry = new AdapterRegistry();

  it("registers a distinct adapter per liquid asset class", () => {
    expect(registry.get(AssetClass.FOREX)).toBeInstanceOf(ForexAdapter);
    expect(registry.get(AssetClass.CRYPTO)).toBeInstanceOf(CryptoAdapter);
    expect(registry.get(AssetClass.COMMODITY)).toBeInstanceOf(CommodityAdapter);
    expect(registry.get(AssetClass.EQUITY)).toBeInstanceOf(EquityAdapter);
    expect(registry.get(AssetClass.BOND)).toBeInstanceOf(BondAdapter);
    expect(registry.get(AssetClass.INDEX)).toBeInstanceOf(IndexAdapter);
    expect(registry.get(AssetClass.ETF)).toBeInstanceOf(ETFAdapter);
    expect(registry.get(AssetClass.OTHER)).toBeInstanceOf(OtherAdapter);
  });

  it("changes the fundamental and market-factor set by asset class", () => {
    const fx = registry.get(AssetClass.FOREX).profile(gbpnzd);
    const crypto = registry.get(AssetClass.CRYPTO).profile(btcusd);
    const metal = registry.get(AssetClass.COMMODITY).profile(xauusd);
    const equity = registry.get(AssetClass.EQUITY).profile(aapl);
    const bond = registry.get(AssetClass.BOND).profile(us10y);
    const index = registry.get(AssetClass.INDEX).profile(spx);
    const etf = registry.get(AssetClass.ETF).profile(spy);

    expect(fx.relevantFundamentals).toEqual(expect.arrayContaining(["central banks", "interest rates"]));
    expect(crypto.relevantFundamentals).toEqual(expect.arrayContaining(["funding", "open interest", "BTC dominance"]));
    expect(metal.relevantFundamentals).toEqual(expect.arrayContaining(["inventories", "USD", "real yields"]));
    expect(equity.relevantFundamentals).toEqual(expect.arrayContaining(["earnings", "guidance", "valuation"]));
    expect(bond.relevantFundamentals).toEqual(expect.arrayContaining(["yield curve", "term premium", "auction results"]));
    expect(index.relevantFundamentals).toEqual(expect.arrayContaining(["constituents", "sector rotation"]));
    expect(etf.relevantFundamentals).toEqual(expect.arrayContaining(["underlying basket", "flows"]));

    expect(fx.relevantFundamentals).not.toEqual(crypto.relevantFundamentals);
    expect(equity.relevantEvents).toContain("earnings");
    expect(crypto.relevantEvents).toContain("token unlock");
    expect(bond.relevantEvents).toContain("auction");
    expect(metal.relevantIntermarket).toEqual(expect.arrayContaining(["USD", "real yields"]));
  });

  it("does not use identical factor weights across asset classes", () => {
    const fx = registry.get(AssetClass.FOREX).defaultWeights(ctx(AssetClass.FOREX));
    const crypto = registry.get(AssetClass.CRYPTO).defaultWeights(ctx(AssetClass.CRYPTO));
    const equity = registry.get(AssetClass.EQUITY).defaultWeights(ctx(AssetClass.EQUITY));
    const bond = registry.get(AssetClass.BOND).defaultWeights(ctx(AssetClass.BOND));
    const metal = registry.get(AssetClass.COMMODITY).defaultWeights(ctx(AssetClass.COMMODITY));

    expect(fx[FactorKey.MACRO]).toBeGreaterThan(crypto[FactorKey.MACRO]);
    expect(crypto[FactorKey.LIQUIDITY]).toBeGreaterThan(fx[FactorKey.LIQUIDITY]);
    expect(equity[FactorKey.FUNDAMENTAL]).toBeGreaterThan(fx[FactorKey.FUNDAMENTAL]);
    expect(bond[FactorKey.MACRO]).toBeGreaterThan(metal[FactorKey.SENTIMENT]);
    expect(metal[FactorKey.FUNDAMENTAL]).toBeGreaterThan(crypto[FactorKey.FUNDAMENTAL]);

    for (const weights of [fx, crypto, equity, bond, metal]) {
      const sum = Object.values(weights).reduce((s, v) => s + v, 0);
      expect(sum).toBeCloseTo(1, 8);
    }
  });

  it("describes relative-value frames per asset class", () => {
    expect(registry.get(AssetClass.FOREX).relativeValueFrame(gbpnzd).description).toMatch(/BASE GBP vs QUOTE NZD/);
    expect(registry.get(AssetClass.CRYPTO).relativeValueFrame(btcusd).description).toMatch(/BTC/);
    expect(registry.get(AssetClass.EQUITY).relativeValueFrame(aapl).legs).toContain("technology");
    expect(registry.get(AssetClass.BOND).relativeValueFrame(us10y).description).toMatch(/alternative yield/);
  });

  it("falls back to a data-driven profile for OTHER instead of inventing asset-specific drivers", () => {
    const other = instrument({
      id: "other-xyz",
      symbol: "XYZ",
      name: "Uncatalogued instrument",
      assetClass: AssetClass.OTHER,
    });
    const adapter = registry.get(AssetClass.OTHER);
    const profile = adapter.profile(other);
    const weights = adapter.defaultWeights(ctx(AssetClass.OTHER));

    expect(adapter.relativeValueFrame(other).legs).toContain("XYZ");
    expect(profile.assetClass).toBe(AssetClass.OTHER);
    expect(Object.values(weights).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 8);
  });
});
