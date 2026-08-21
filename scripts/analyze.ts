#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createEngine, formatDecisionCard, formatUniverseTable, SnapshotValidationError, UniverseScanner } from "../src/index.js";
import { AS_OF, FIXTURE_SNAPSHOTS, type FixtureName } from "../tests/fixtures.js";
import { marketSnapshotSchema } from "../src/schemas/index.js";

const engine = createEngine();

function usage(): string {
  return [
    "Usage:",
    "  npx tsx scripts/analyze.ts <fixture>",
    "  npx tsx scripts/analyze.ts --json <fixture>",
    "  npx tsx scripts/analyze.ts --file <snapshot.json>",
    "  npx tsx scripts/analyze.ts --universe",
    "",
    `Fixtures: ${Object.keys(FIXTURE_SNAPSHOTS).join(", ")}`,
    "",
    "JSON snapshots must be a MarketSnapshot. The engine does not fetch live prices.",
  ].join("\n");
}

function analyzeNamed(name: string, asJson: boolean): void {
  const factory = FIXTURE_SNAPSHOTS[name as FixtureName];
  if (!factory) {
    process.stderr.write(`unknown fixture '${name}'\n${usage()}\n`);
    process.exitCode = 1;
    return;
  }
  printReport(engine.analyze(factory(), { asOf: AS_OF }), asJson);
}

function analyzeFile(path: string, asJson: boolean): void {
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  const snapshot = marketSnapshotSchema.parse(raw);
  printReport(engine.analyze(snapshot), asJson);
}

function printReport(report: ReturnType<typeof engine.analyze>, asJson: boolean): void {
  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, dateReplacer, 2)}\n`);
    return;
  }
  process.stdout.write(`${formatDecisionCard(report)}\n`);
}

function dateReplacer(_key: string, value: unknown): unknown {
  return value instanceof Date ? value.toISOString() : value;
}

const args = process.argv.slice(2);
try {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    process.stdout.write(`${usage()}\n`);
  } else if (args[0] === "--universe") {
    const scanner = new UniverseScanner(engine);
    const rows = scanner.scan(
      Object.values(FIXTURE_SNAPSHOTS).map((factory) => factory()),
      { asOf: AS_OF },
    );
    process.stdout.write(`${formatUniverseTable(rows)}\n`);
  } else if (args[0] === "--file") {
    const path = args[1];
    if (!path) {
      process.stderr.write(`--file requires a path\n${usage()}\n`);
      process.exitCode = 1;
    } else {
      analyzeFile(path, args.includes("--json"));
    }
  } else if (args[0] === "--json") {
    const name = args[1];
    if (!name) {
      process.stderr.write(`--json requires a fixture name\n${usage()}\n`);
      process.exitCode = 1;
    } else {
      analyzeNamed(name, true);
    }
  } else {
    const name = args[0];
    if (!name) {
      process.stdout.write(`${usage()}\n`);
    } else {
      analyzeNamed(name, args.includes("--json"));
    }
  }
} catch (error) {
  if (error instanceof SnapshotValidationError) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
