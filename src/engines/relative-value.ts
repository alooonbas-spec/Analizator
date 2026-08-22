import type { AssetClassAdapter } from "../adapters/types.js";
import { RelativeValueKind } from "../types/enums.js";
import type { EngineScore } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import { TimeHorizon } from "../types/enums.js";
import { assessment, scoreFromAssessments } from "./scoring.js";

export class RelativeValueEngine {
  evaluate(snapshot: MarketSnapshot, adapter: AssetClassAdapter): {
    score: EngineScore;
    kind: RelativeValueKind;
  } {
    const frame = adapter.relativeValueFrame(snapshot.instrument);
    if (snapshot.relativeValue.length === 0) {
      return {
        score: scoreFromAssessments("relativeStrength", [], [`relative value (${frame.description})`]),
        kind: RelativeValueKind.UNKNOWN,
      };
    }
    const assessments = snapshot.relativeValue.map((obs) =>
      assessment({
        name: obs.pair,
        signed: obs.value,
        importance: 75,
        confidence: obs.source.reliability * 100,
        timeHorizon: TimeHorizon.SHORT,
        source: obs.source,
        timestamp: obs.source.timestamp,
        notes: [frame.description, obs.notes ?? obs.kind],
      }),
    );
    const net = assessments.reduce((sum, a) => sum + (a.direction === "POSITIVE" ? a.strength : a.direction === "NEGATIVE" ? -a.strength : 0), 0);
    const kinds = new Set(snapshot.relativeValue.map((o) => o.kind));
    let kind: RelativeValueKind = RelativeValueKind.ALIGNED;
    if (kinds.has("DISLOCATION")) {
      kind = RelativeValueKind.DISLOCATION;
    } else if (kinds.has("DIVERGENCE")) {
      kind = RelativeValueKind.DIVERGENCE;
    } else if (net > 15) {
      kind = RelativeValueKind.RELATIVE_STRENGTH;
    } else if (net < -15) {
      kind = RelativeValueKind.RELATIVE_WEAKNESS;
    }
    return { score: scoreFromAssessments("relativeStrength", assessments, []), kind };
  }
}
