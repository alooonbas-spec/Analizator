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

export function asSnapshotValidationError(error: unknown): SnapshotValidationError | undefined {
  return error instanceof ZodError ? new SnapshotValidationError(error) : undefined;
}
