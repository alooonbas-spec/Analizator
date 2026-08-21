import { createEngine } from "../src/factory.js";
import { formatDecisionCard } from "../src/output/formatter.js";
import {
  forexSnapshot,
  cryptoSnapshot,
  commoditySnapshot,
  equitySnapshot,
  bondSnapshot,
  AS_OF,
} from "../tests/fixtures.js";

const engine = createEngine();

const reports = [
  engine.analyze(forexSnapshot(), { asOf: AS_OF }),
  engine.analyze(cryptoSnapshot(), { asOf: AS_OF }),
  engine.analyze(commoditySnapshot(), { asOf: AS_OF }),
  engine.analyze(equitySnapshot(), { asOf: AS_OF }),
  engine.analyze(bondSnapshot(), { asOf: AS_OF }),
];

for (const report of reports) {
  process.stdout.write(`${formatDecisionCard(report)}\n`);
}
