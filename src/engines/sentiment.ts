import type { AssetClassAdapter } from "../adapters/types.js";
import { SourceRank } from "../types/enums.js";
import type { EngineScore } from "../types/analysis.js";
import type { MarketSnapshot } from "../types/market.js";
import { TimeHorizon } from "../types/enums.js";
import { assessment, scoreFromAssessments } from "./scoring.js";

export class SentimentEngine {
  evaluate(snapshot: MarketSnapshot, adapter: AssetClassAdapter): EngineScore {
    const relevant = adapter.relevantSentiment().map((s) => s.toLowerCase());
    if (snapshot.sentiment.length === 0) {
      return scoreFromAssessments("sentiment", [], ["sentiment observations"]);
    }
    const assessments = [];
    for (const obs of snapshot.sentiment) {
      const name = obs.name.toLowerCase();
      const allowed = relevant.some((r) => name.includes(r.split(" ")[0] ?? r) || r.includes(name.split(" ")[0] ?? name));
      if (!allowed && relevant.length > 0) {
        continue;
      }
      const span = obs.scaleMax - obs.scaleMin;
      if (span === 0) {
        continue;
      }
      const mid = (obs.scaleMax + obs.scaleMin) / 2;
      const signed = (obs.value - mid) / (span / 2);
      const notes = [obs.notes ?? `value=${obs.value} on [${obs.scaleMin}, ${obs.scaleMax}]`];
      if (obs.source.rank === SourceRank.SOCIAL_MEDIA) {
        notes.push("social media used as sentiment only, not as factual confirmation");
      }
      assessments.push(
        assessment({
          name: obs.name,
          signed,
          importance: obs.source.rank === SourceRank.SOCIAL_MEDIA ? 35 : 65,
          confidence: obs.source.reliability * 100,
          timeHorizon: TimeHorizon.SHORT,
          source: obs.source,
          timestamp: obs.source.timestamp,
          notes,
        }),
      );
    }
    return scoreFromAssessments("sentiment", assessments, []);
  }
}
