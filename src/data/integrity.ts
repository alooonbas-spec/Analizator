import { MarketDataIntegrityError } from "../errors.js";
import type { Candle, MarketSnapshot } from "../types/market.js";

/** Minimum bars two distinct timeframe series must share before an exact-match run is treated as aliasing rather than coincidence. */
const ALIAS_MIN_BARS = 8;

/**
 * Structural checks that catch data that is wrong, not just malformed.
 * Zod already rejects malformed shapes (NaN, inverted OHLC, bad dates).
 * This catches the class of bug where the shape is fine but the content
 * belongs to a different instrument or a different timeframe: a snapshot
 * that quietly carries another instrument's candles, a series filed under
 * "H1" whose bars are actually "M1", or a bar dated after the point in
 * time being analyzed.
 *
 * Throws MarketDataIntegrityError and stops analysis rather than letting
 * an engine silently score contaminated data.
 */
export function assertSnapshotIntegrity(snapshot: MarketSnapshot, asOf: Date, expectedInstrumentId?: string): void {
  if (expectedInstrumentId !== undefined && snapshot.instrument.id !== expectedInstrumentId) {
    throw new MarketDataIntegrityError(
      `requested instrument '${expectedInstrumentId}' but snapshot carries '${snapshot.instrument.id}' (${snapshot.instrument.symbol}) — refusing to analyze data for the wrong instrument`,
      {
        requestedInstrumentId: expectedInstrumentId,
        receivedInstrumentId: snapshot.instrument.id,
        source: snapshot.quote.source.source,
        timestamp: snapshot.quote.timestamp.toISOString(),
      },
    );
  }

  const entries = Object.entries(snapshot.candles);
  for (const [declaredTimeframe, series] of entries) {
    assertCandleSeriesIntegrity(snapshot.instrument.symbol, snapshot.instrument.id, declaredTimeframe, series, asOf);
  }
  checkNoAliasedSeries(snapshot, entries);
}

/**
 * Per-series checks reusable outside a full MarketSnapshot: a
 * MarketDataProvider.fetchCandles() implementation returns exactly this
 * shape (one series for one requested timeframe), so this is the same
 * guard a provider boundary can run before a bad series ever reaches a
 * snapshot. `label` is a human-readable instrument label (symbol or id)
 * for the error message; `receivedInstrumentId` is what goes in the
 * structured error detail.
 */
export function assertCandleSeriesIntegrity(
  label: string,
  receivedInstrumentId: string,
  declaredTimeframe: string,
  series: readonly Candle[],
  asOf: Date,
): void {
  checkTimeframeLabels(label, receivedInstrumentId, declaredTimeframe, series);
  checkChronology(label, receivedInstrumentId, declaredTimeframe, series);
  checkNotFromTheFuture(label, receivedInstrumentId, declaredTimeframe, series, asOf);
}

function checkTimeframeLabels(
  label: string,
  receivedInstrumentId: string,
  declaredTimeframe: string,
  series: readonly Candle[],
): void {
  const mislabeled = series.find((c) => c.timeframe !== declaredTimeframe);
  if (mislabeled) {
    throw new MarketDataIntegrityError(
      `candle series filed under '${declaredTimeframe}' on ${label} contains a bar labeled '${mislabeled.timeframe}' — a lower timeframe cannot be passed as a higher one just because the object shape matches`,
      {
        receivedInstrumentId,
        timeframe: declaredTimeframe,
        source: mislabeled.source.source,
        timestamp: mislabeled.closeTime.toISOString(),
      },
    );
  }
}

function checkChronology(
  label: string,
  receivedInstrumentId: string,
  timeframe: string,
  series: readonly Candle[],
): void {
  for (let i = 1; i < series.length; i += 1) {
    const prev = series[i - 1];
    const curr = series[i];
    if (!prev || !curr) {
      continue;
    }
    if (curr.closeTime.getTime() <= prev.closeTime.getTime()) {
      throw new MarketDataIntegrityError(
        `${label} ${timeframe} candles are not strictly chronological (or contain a duplicate timestamp) at index ${i}`,
        {
          receivedInstrumentId,
          timeframe,
          source: curr.source.source,
          timestamp: curr.closeTime.toISOString(),
        },
      );
    }
  }
}

function checkNotFromTheFuture(
  label: string,
  receivedInstrumentId: string,
  timeframe: string,
  series: readonly Candle[],
  asOf: Date,
): void {
  const future = series.find((c) => c.closeTime.getTime() > asOf.getTime());
  if (future) {
    throw new MarketDataIntegrityError(
      `${label} ${timeframe} candle closes at ${future.closeTime.toISOString()}, after asOf ${asOf.toISOString()} — future bars are not knowable at analysis time`,
      {
        receivedInstrumentId,
        timeframe,
        source: future.source.source,
        timestamp: future.closeTime.toISOString(),
      },
    );
  }
}

function checkNoAliasedSeries(snapshot: MarketSnapshot, entries: ReadonlyArray<[string, Candle[]]>): void {
  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const [tfA, seriesA] = entries[i] ?? [];
      const [tfB, seriesB] = entries[j] ?? [];
      if (!tfA || !tfB || !seriesA || !seriesB) {
        continue;
      }
      if (seriesA.length < ALIAS_MIN_BARS || seriesA.length !== seriesB.length) {
        continue;
      }
      if (seriesA === seriesB || isIdenticalSeries(seriesA, seriesB)) {
        const last = seriesA[seriesA.length - 1];
        throw new MarketDataIntegrityError(
          `${snapshot.instrument.symbol} timeframes '${tfA}' and '${tfB}' hold identical OHLC series — independent timeframes cannot share the same underlying bars`,
          {
            receivedInstrumentId: snapshot.instrument.id,
            timeframe: `${tfA}/${tfB}`,
            source: last?.source.source,
            timestamp: last?.closeTime.toISOString(),
          },
        );
      }
    }
  }
}

function isIdenticalSeries(a: readonly Candle[], b: readonly Candle[]): boolean {
  return a.every((barA, idx) => {
    const barB = b[idx];
    return (
      barB !== undefined &&
      barA.closeTime.getTime() === barB.closeTime.getTime() &&
      barA.open === barB.open &&
      barA.high === barB.high &&
      barA.low === barB.low &&
      barA.close === barB.close
    );
  });
}
