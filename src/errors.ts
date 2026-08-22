import { ZodError, type ZodIssue } from "zod";

export class SnapshotValidationError extends Error {
  readonly issues: ZodIssue[];

  constructor(error: ZodError) {
    super(`snapshot failed validation (${error.issues.length} issue(s))`);
    this.name = "SnapshotValidationError";
    this.issues = error.issues;
  }
}

export class PaperExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaperExecutionError";
  }
}

export interface MarketDataIntegrityDetail {
  requestedInstrumentId?: string;
  receivedInstrumentId: string;
  timeframe?: string;
  source?: string;
  timestamp?: string;
}

/**
 * Thrown instead of a LONG/SHORT/NO_TRADE decision whenever a market data
 * snapshot fails an integrity check (wrong instrument, mislabeled
 * timeframe, non-chronological or duplicated candle series, or a candle
 * dated after the analysis asOf). Analysis must stop, not guess.
 */
export class MarketDataIntegrityError extends Error {
  readonly detail: MarketDataIntegrityDetail;

  constructor(message: string, detail: MarketDataIntegrityDetail) {
    super(message);
    this.name = "MarketDataIntegrityError";
    this.detail = detail;
  }
}

export function asSnapshotValidationError(error: unknown): SnapshotValidationError | undefined {
  return error instanceof ZodError ? new SnapshotValidationError(error) : undefined;
}
