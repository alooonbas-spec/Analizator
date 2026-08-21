import { createEngine } from "../src/factory.js";
import { formatDecisionCard } from "../src/output/formatter.js";
import { AS_OF, FIXTURE_SNAPSHOTS } from "../tests/fixtures.js";

const engine = createEngine();

for (const factory of Object.values(FIXTURE_SNAPSHOTS)) {
  process.stdout.write(`${formatDecisionCard(engine.analyze(factory(), { asOf: AS_OF }))}\n`);
}
