import { AssetClass } from "../types/enums.js";
import {
  BondAdapter,
  CommodityAdapter,
  CryptoAdapter,
  EquityAdapter,
  ETFAdapter,
  ForexAdapter,
  IndexAdapter,
  OtherAdapter,
} from "./classes.js";
import type { AssetClassAdapter } from "./types.js";

export class AdapterRegistry {
  private readonly adapters: Map<AssetClass, AssetClassAdapter>;

  constructor(adapters?: readonly AssetClassAdapter[]) {
    const list =
      adapters ??
      [
        new ForexAdapter(),
        new CryptoAdapter(),
        new CommodityAdapter(),
        new EquityAdapter(),
        new BondAdapter(),
        new IndexAdapter(),
        new ETFAdapter(),
        new OtherAdapter(),
      ];
    this.adapters = new Map(list.map((a) => [a.assetClass, a]));
  }

  get(assetClass: AssetClass): AssetClassAdapter {
    const adapter = this.adapters.get(assetClass) ?? this.adapters.get(AssetClass.OTHER);
    if (!adapter) {
      throw new Error(`no adapter registered for ${assetClass}`);
    }
    return adapter;
  }

  all(): readonly AssetClassAdapter[] {
    return [...this.adapters.values()];
  }
}

export type { AssetClassAdapter, RelativeValueFrame, WeightingContext } from "./types.js";
export { applyRegimeTilt, normalizeWeights } from "./types.js";
export {
  BondAdapter,
  CommodityAdapter,
  CryptoAdapter,
  EquityAdapter,
  ETFAdapter,
  ForexAdapter,
  IndexAdapter,
  OtherAdapter,
} from "./classes.js";
