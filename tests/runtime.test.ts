import { describe, expect, it } from "vitest";
import {
  MemoryPaperBroker,
  PaperExecutionError,
  RegistryCandleProvider,
  SnapshotValidationError,
  SnapshotWalkForward,
  UniversalAnalysisPipeline,
} from "../src/index.js";
import { AS_OF, forexSnapshot } from "./fixtures.js";

describe("SnapshotValidationError", () => {
  it("rejects a malformed snapshot instead of inventing fields", () => {
    const engine = new UniversalAnalysisPipeline();
    expect(() => engine.analyze({} as never)).toThrow(SnapshotValidationError);
  });
});

describe("MemoryPaperBroker", () => {
  it("refuses to fill without an explicit price", async () => {
    const broker = new MemoryPaperBroker();
    await expect(
      broker.submit({
        instrument: "GBPNZD",
        direction: "LONG",
        quantity: 1,
        scenario: {
          instrument: "GBPNZD",
          direction: "LONG",
          timeHorizon: "SHORT",
          confidence: 50,
          dominantFactors: [],
          conflictingFactors: [],
          catalysts: [],
          risks: [],
          reasoningSummary: "test",
        },
      }),
    ).rejects.toBeInstanceOf(PaperExecutionError);
  });

  it("records a fill when the caller supplies the price", async () => {
    const broker = new MemoryPaperBroker();
    const fill = await broker.submit({
      instrument: "GBPNZD",
      direction: "LONG",
      quantity: 10_000,
      fillPrice: 2.15,
      scenario: {
        instrument: "GBPNZD",
        direction: "LONG",
        timeHorizon: "SHORT",
        confidence: 50,
        dominantFactors: [],
        conflictingFactors: [],
        catalysts: [],
        risks: [],
        reasoningSummary: "test",
      },
    });
    expect(fill.fillPrice).toBe(2.15);
    expect(broker.fills).toHaveLength(1);
  });
});

describe("RegistryCandleProvider", () => {
  it("returns an empty series when nothing was registered", async () => {
    const provider = new RegistryCandleProvider();
    await expect(provider.fetchCandles("EURUSD", "H1", AS_OF)).resolves.toEqual([]);
  });
});

describe("SnapshotWalkForward", () => {
  it("runs the same pipeline over caller-supplied snapshots", () => {
    const engine = new UniversalAnalysisPipeline();
    const result = new SnapshotWalkForward(engine).run([forexSnapshot(), forexSnapshot()]);
    expect(result.reports).toHaveLength(2);
    expect(result.notes.join(" ")).toMatch(/were synthesized/);
  });
});
