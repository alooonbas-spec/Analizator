import type { AssetClassAdapter } from "../adapters/types.js";
import type { EngineScore } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import { isFactEligible } from "../data/sources.js";
import { assessment, scoreFromAssessments } from "./scoring.js";

export class FundamentalEngine {
  evaluate(snapshot: MarketSnapshot, adapter: AssetClassAdapter): EngineScore {
    const relevant = new Set(adapter.relevantFundamentals().map((s) => s.toLowerCase()));
    const missing: string[] = [];
    const assessments = [];
    for (const name of relevant) {
      const matches = snapshot.fundamentals.filter(
        (f) => isFactEligible(f.source.rank) && f.name.toLowerCase().includes(name.split(" ")[0] ?? name),
      );
      if (matches.length === 0) {
        missing.push(name);
        continue;
      }
      for (const item of matches) {
        const signed = item.directionHint ?? 0;
        assessments.push(
          assessment({
            name: item.name,
            signed,
            importance: 80,
            confidence: item.source.reliability * 100,
            timeHorizon: item.timeHorizon,
            source: item.source,
            timestamp: item.source.timestamp,
            notes: item.notes ? [item.notes] : [`value=${item.value}${item.unit ? ` ${item.unit}` : ""}`],
          }),
        );
      }
    }
    if (assessments.length === 0 && snapshot.fundamentals.length === 0) {
      missing.push("fundamentals");
    }
    return scoreFromAssessments("fundamental", assessments, missing);
  }
}
