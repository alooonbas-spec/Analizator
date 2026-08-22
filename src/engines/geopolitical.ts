import type { AssetClassAdapter } from "../adapters/types.js";
import type { EngineScore } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import { isFactEligible } from "../data/sources.js";
import { TimeHorizon } from "../types/enums.js";
import { assessment, scoreFromAssessments } from "./scoring.js";

export class GeopoliticalEngine {
  evaluate(snapshot: MarketSnapshot, adapter: AssetClassAdapter): EngineScore {
    if (snapshot.geopolitics.length === 0) {
      return scoreFromAssessments("geopolitical", [], []);
    }
    const symbol = snapshot.instrument.symbol.toUpperCase();
    const currency = snapshot.instrument.currency.toUpperCase();
    const quote = snapshot.instrument.quoteCurrency.toUpperCase();
    const country = snapshot.instrument.country?.toUpperCase();
    const sector = snapshot.instrument.sector?.toLowerCase();
    const assessments = [];
    for (const event of snapshot.geopolitics) {
      if (!isFactEligible(event.source.rank)) {
        continue;
      }
      const touchesInstrument =
        event.affectedCurrencies.some((c) => [currency, quote, symbol].includes(c.toUpperCase())) ||
        event.affectedCompanies.some((c) => c.toUpperCase() === symbol) ||
        (country !== undefined && event.affectedCountries.some((c) => c.toUpperCase() === country)) ||
        (sector !== undefined && event.affectedIndustries.some((i) => i.toLowerCase() === sector)) ||
        event.affectedCommodities.some((c) => symbol.includes(c.toUpperCase()));
      if (!touchesInstrument) {
        continue;
      }
      const transmission = event.mechanism;
      const signed =
        (event.capitalFlowImpact ?? 0) * 0.5 +
        (event.supplyChainImpact ?? 0) * 0.3 +
        (event.riskSentimentImpact ?? 0) * 0.2;
      assessments.push(
        assessment({
          name: event.name,
          signed,
          importance: event.importance,
          confidence: event.source.reliability * 100,
          timeHorizon: TimeHorizon.SHORT,
          source: event.source,
          timestamp: event.timestamp,
          notes: [
            `mechanism=${transmission}`,
            "geopolitical risk is not mapped to a blanket BUY/SELL",
            `affected currencies=${event.affectedCurrencies.join(",") || "n/a"}`,
            `affected commodities=${event.affectedCommodities.join(",") || "n/a"}`,
          ],
        }),
      );
    }
    void adapter;
    return scoreFromAssessments("geopolitical", assessments, []);
  }
}
