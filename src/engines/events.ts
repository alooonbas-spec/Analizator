import { EVENT_RISK_BLOCK_MS, EVENT_RISK_NEAR_MS } from "../constants.js";
import { CatalystWindow, TimeHorizon } from "../types/enums.js";
import type { EngineScore } from "../types/analysis.js";
import type { CalendarEvent, MarketSnapshot } from "../types/market.js";
import { assessment, scoreFromAssessments } from "./scoring.js";

export interface EventTransmission {
  event: string;
  mechanism: string;
  assetImpact: string;
  expectedDirection: string;
  confidence: number;
  timeHorizon: TimeHorizon;
  immediate: string;
  shortTerm: string;
  mediumTerm: string;
  longTerm: string;
}

export class EventEngine {
  map(snapshot: MarketSnapshot): EventTransmission[] {
    return snapshot.events.map((event) => ({
      event: event.name,
      mechanism: event.category,
      assetImpact: snapshot.instrument.symbol,
      expectedDirection: event.expectedImpact ?? "unknown — initial reaction is not assumed to persist",
      confidence: event.source.reliability * event.importance,
      timeHorizon: TimeHorizon.SHORT,
      immediate: "reaction may reverse; do not treat the first print as the thesis",
      shortTerm: event.historicalReaction ?? "no historical reaction supplied",
      mediumTerm: event.currentPositioning ?? "no positioning supplied",
      longTerm: "persist only if confirmed by policy/flow data after the event",
    }));
  }
}

export class EventRiskEngine {
  evaluate(snapshot: MarketSnapshot, asOf: Date): { score: EngineScore; risk: number; blocking: boolean } {
    const upcoming = snapshot.events.filter((e) => e.timestamp.getTime() >= asOf.getTime());
    if (upcoming.length === 0) {
      return { score: scoreFromAssessments("eventRisk", [], []), risk: 0, blocking: false };
    }
    let risk = 0;
    let blocking = false;
    const assessments = upcoming.map((event) => {
      const delta = event.timestamp.getTime() - asOf.getTime();
      const near = delta <= EVENT_RISK_NEAR_MS;
      const block = delta <= EVENT_RISK_BLOCK_MS && event.importance >= 80;
      if (block) {
        blocking = true;
      }
      const proximity = near ? 1 : Math.max(0, 1 - delta / (7 * 24 * 60 * 60 * 1000));
      const local = (event.importance / 100) * proximity * 100;
      risk = Math.max(risk, local);
      return assessment({
        name: event.name,
        signed: 0,
        importance: event.importance,
        confidence: event.source.reliability * 100,
        timeHorizon: TimeHorizon.IMMEDIATE,
        source: event.source,
        timestamp: event.timestamp,
        notes: [
          `in=${delta}ms importance=${event.importance}`,
          near ? "REDUCE CONFIDENCE — high-impact event is near" : "event is on the calendar",
          block ? "NO_TRADE window — event too close" : "tradable if other gates pass",
        ],
      });
    });
    return { score: scoreFromAssessments("eventRisk", assessments, []), risk, blocking };
  }
}

export class CatalystEngine {
  calendar(events: readonly CalendarEvent[], asOf: Date): Record<CatalystWindow, CalendarEvent[]> {
    const day = 24 * 60 * 60 * 1000;
    const buckets: Record<CatalystWindow, CalendarEvent[]> = {
      [CatalystWindow.TODAY]: [],
      [CatalystWindow.NEXT_24H]: [],
      [CatalystWindow.NEXT_7_DAYS]: [],
      [CatalystWindow.NEXT_30_DAYS]: [],
    };
    for (const event of events) {
      const delta = event.timestamp.getTime() - asOf.getTime();
      if (delta < 0) {
        continue;
      }
      if (delta <= day) {
        buckets[CatalystWindow.TODAY].push(event);
        buckets[CatalystWindow.NEXT_24H].push(event);
      }
      if (delta <= 7 * day) {
        buckets[CatalystWindow.NEXT_7_DAYS].push(event);
      }
      if (delta <= 30 * day) {
        buckets[CatalystWindow.NEXT_30_DAYS].push(event);
      }
    }
    return buckets;
  }
}
