import { AdapterRegistry } from "./adapters/index.js";
import { UniversalAnalysisPipeline } from "./engines/pipeline.js";
import { MemoryLogger } from "./logging/logger.js";

export function createEngine(adapters?: AdapterRegistry): UniversalAnalysisPipeline {
  return new UniversalAnalysisPipeline(adapters ?? new AdapterRegistry(), new MemoryLogger("info"));
}
