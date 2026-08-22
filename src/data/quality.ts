import {
  MACRO_STALE_MS,
  PRICE_STALE_MS,
} from "../constants.js";
import { SourceRank } from "../types/enums.js";
import type { DataQualityReport, DataSourceRef } from "../types/market.js";

export function freshnessMs(source: DataSourceRef, asOf: Date): number {
  return Math.max(0, asOf.getTime() - source.timestamp.getTime());
}

export function isStale(source: DataSourceRef, asOf: Date, maxAgeMs: number): boolean {
  return freshnessMs(source, asOf) > maxAgeMs;
}

export function qualityReport(
  source: DataSourceRef,
  asOf: Date,
  maxAgeMs: number,
): DataQualityReport {
  const age = freshnessMs(source, asOf);
  const stale = age > maxAgeMs;
  const notes: string[] = [];
  if (stale) {
    notes.push(`source ${source.source} is stale by ${age - maxAgeMs}ms`);
  }
  if (source.reliability < 0.5) {
    notes.push(`source ${source.source} reliability ${source.reliability} is below 0.5`);
  }
  if (source.rank === SourceRank.SOCIAL_MEDIA) {
    notes.push("social media is usable for sentiment only, not as a fact source");
  }
  return {
    source,
    freshnessMs: age,
    stale,
    usable: !stale && source.reliability >= 0.4,
    notes,
  };
}

export function priceFreshness(source: DataSourceRef, asOf: Date): DataQualityReport {
  return qualityReport(source, asOf, PRICE_STALE_MS);
}

export function macroFreshness(source: DataSourceRef, asOf: Date): DataQualityReport {
  return qualityReport(source, asOf, MACRO_STALE_MS);
}

export function preferredSource<T extends { source: DataSourceRef }>(items: readonly T[]): T | undefined {
  if (items.length === 0) {
    return undefined;
  }
  return [...items].sort((a, b) => {
    if (a.source.rank !== b.source.rank) {
      return a.source.rank - b.source.rank;
    }
    return b.source.timestamp.getTime() - a.source.timestamp.getTime();
  })[0];
}

export function socialOnly(source: DataSourceRef): boolean {
  return source.rank === SourceRank.SOCIAL_MEDIA;
}
