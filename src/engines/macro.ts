import type { AssetClassAdapter } from "../adapters/types.js";
import type { EngineScore } from "../types/analysis.js";
import type { CentralBankState, MarketSnapshot } from "../types/market.js";
import { isFactEligible } from "../data/sources.js";
import { TimeHorizon } from "../types/enums.js";
import { assessment, scoreFromAssessments } from "./scoring.js";

function surpriseSigned(print: { actual?: number; forecast?: number; direction?: number }): number | undefined {
  if (print.direction !== undefined) {
    return print.direction;
  }
  if (print.actual === undefined || print.forecast === undefined) {
    return undefined;
  }
  const scale = Math.max(Math.abs(print.forecast), 1e-9);
  return (print.actual - print.forecast) / scale;
}

export class MacroEngine {
  evaluate(snapshot: MarketSnapshot, adapter: AssetClassAdapter): EngineScore {
    const relevant = adapter.relevantEvents().map((s) => s.toLowerCase());
    const missing: string[] = [];
    const assessments = [];
    if (snapshot.macro.length === 0) {
      missing.push("macro prints");
    }
    for (const print of snapshot.macro) {
      if (!isFactEligible(print.source.rank)) {
        continue;
      }
      const matchesRelevant = relevant.some((r) => print.name.toLowerCase().includes(r.split(" ")[0] ?? r));
      if (!matchesRelevant && relevant.length > 0) {
        continue;
      }
      const signed = surpriseSigned(print);
      if (signed === undefined) {
        missing.push(`${print.name} surprise`);
        continue;
      }
      assessments.push(
        assessment({
          name: print.name,
          signed,
          importance: print.importance,
          confidence: print.source.reliability * 100 * (print.expectedPersistence ?? 0.6),
          timeHorizon: TimeHorizon.SHORT,
          source: print.source,
          timestamp: print.timestamp,
          notes: [
            `actual=${print.actual ?? "n/a"} forecast=${print.forecast ?? "n/a"} previous=${print.previous ?? "n/a"}`,
            print.marketExpectation ? `marketExpectation=${print.marketExpectation}` : "no marketExpectation supplied",
          ],
        }),
      );
    }
    return scoreFromAssessments("macro", assessments, missing);
  }
}

export class CentralBankEngine {
  evaluate(snapshot: MarketSnapshot): EngineScore {
    const banks = snapshot.centralBank ?? [];
    if (banks.length === 0) {
      return scoreFromAssessments("centralBank", [], ["central bank state"]);
    }
    const assessments = banks.filter((b) => isFactEligible(b.source.rank)).map((bank) => this.assess(bank));
    return scoreFromAssessments("centralBank", assessments, []);
  }

  private assess(bank: CentralBankState) {
    const current = bank.policyRate;
    const expected = bank.expectedFutureRate;
    let signed = 0;
    const notes: string[] = [`institution=${bank.institution}`];
    if (current !== undefined && expected !== undefined) {
      signed = expected - current;
      notes.push(
        `currentPolicy=${current} expectedFuturePolicy=${expected} gap=${signed}`,
        "current policy rate is not treated as a sufficient signal by itself",
      );
    } else {
      notes.push("policy path incomplete: current and/or expected future rate missing");
    }
    if (bank.qeQtStance === "QE") {
      signed += 0.15;
      notes.push("balance-sheet stance QE eases financial conditions");
    } else if (bank.qeQtStance === "QT") {
      signed -= 0.15;
      notes.push("balance-sheet stance QT tightens financial conditions");
    }
    if (bank.forwardGuidance) {
      notes.push(`forwardGuidance=${bank.forwardGuidance}`);
    }
    return assessment({
      name: `${bank.institution} policy path`,
      signed,
      importance: 90,
      confidence: current !== undefined && expected !== undefined ? bank.source.reliability * 100 : 30,
      timeHorizon: TimeHorizon.MEDIUM,
      source: bank.source,
      timestamp: bank.source.timestamp,
      notes,
    });
  }
}
