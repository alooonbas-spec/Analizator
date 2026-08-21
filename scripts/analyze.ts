#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createEngine, CandleReplay, formatComparison, formatCompleteness, formatDecisionCard, formatPaperReplay, formatReplay, formatUniverseTable, formatWalk, InstrumentComparer, loadSnapshotsFromDir, ReplayPaperTrader, SnapshotValidationError, SnapshotWalkForward, UniverseScanner } from "../src/index.js";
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
    "  npx tsx scripts/analyze.ts --compare <fixture> <fixture>",
    "  npx tsx scripts/analyze.ts --audit <fixture>",
    "  npx tsx scripts/analyze.ts --template <fixture>",
    "  npx tsx scripts/analyze.ts --replay <fixture>",
    "  npx tsx scripts/analyze.ts --replay <fixture> --paper",
    "  npx tsx scripts/analyze.ts --walk-dir <directory>",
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
  } else if (args[0] === "--compare") {
    const leftName = args[1];
    const rightName = args[2];
    if (!leftName || !rightName) {
      process.stderr.write(`--compare requires two fixture names\n${usage()}\n`);
      process.exitCode = 1;
    } else {
      const leftFactory = FIXTURE_SNAPSHOTS[leftName as FixtureName];
      const rightFactory = FIXTURE_SNAPSHOTS[rightName as FixtureName];
      if (!leftFactory || !rightFactory) {
        process.stderr.write(`unknown fixture\n${usage()}\n`);
        process.exitCode = 1;
      } else {
        const comparer = new InstrumentComparer();
        const result = comparer.compare(
          engine.analyze(leftFactory(), { asOf: AS_OF }),
          engine.analyze(rightFactory(), { asOf: AS_OF }),
        );
        process.stdout.write(`${formatComparison(result)}\n`);
      }
    }
  } else if (args[0] === "--audit") {
    const name = args[1];
    const factory = name ? FIXTURE_SNAPSHOTS[name as FixtureName] : undefined;
    if (!factory) {
      process.stderr.write(`--audit requires a fixture name\n${usage()}\n`);
      process.exitCode = 1;
    } else {
      const report = engine.analyze(factory(), { asOf: AS_OF });
      process.stdout.write(`${formatCompleteness(report.completeness)}\nWAIT: ${report.waitConditions.length === 0 ? "none" : report.waitConditions.map((w) => w.gate).join(", ")}\n`);
    }
  } else if (args[0] === "--template") {
    const name = args[1];
    const factory = name ? FIXTURE_SNAPSHOTS[name as FixtureName] : undefined;
    if (!factory) {
      process.stderr.write(`--template requires a fixture name\n${usage()}\n`);
      process.exitCode = 1;
    } else {
      process.stdout.write(`${JSON.stringify(factory(), dateReplacer, 2)}\n`);
    }
  } else if (args[0] === "--replay") {
    const name = args[1];
    const factory = name ? FIXTURE_SNAPSHOTS[name as FixtureName] : undefined;
    const tfFlag = args.indexOf("--tf");
    const timeframe = tfFlag >= 0 ? args[tfFlag + 1] : "D1";
    if (!factory || !timeframe) {
      process.stderr.write(`--replay requires a fixture name\n${usage()}\n`);
      process.exitCode = 1;
    } else {
      const snapshot = factory();
      const result = new CandleReplay(engine).run(snapshot, { timeframe });
      process.stdout.write(`${formatReplay(result)}\n`);
      if (args.includes("--paper")) {
        const series = snapshot.candles[timeframe] ?? [];
        const paper = new ReplayPaperTrader().simulate({ series, reports: result.reports });
        process.stdout.write(`${formatPaperReplay(paper)}\n`);
      }
    }
  } else if (args[0] === "--walk-dir") {
    const dir = args[1];
    if (!dir) {
      process.stderr.write(`--walk-dir requires a directory of snapshot JSON files\n${usage()}\n`);
      process.exitCode = 1;
    } else {
      const snapshots = loadSnapshotsFromDir(dir);
      const result = new SnapshotWalkForward(engine).run(snapshots);
      process.stdout.write(`${formatWalk(result)}\n`);
    }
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
