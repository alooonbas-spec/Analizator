import type { SessionSnapshot } from "../types/analysis.js";

/**
 * Labels the session from instrument metadata. In-session is computed only
 * when explicit trading hours exist — the engine does not assume a venue
 * is open just because a city name is on the instrument.
 */
export class SessionEngine {
  classify(asOf: Date, instrument: { session?: string; tradingHours?: { timezone: string; sessions: ReadonlyArray<{ name: string; open: string; close: string }> } }): SessionSnapshot {
    const named = instrument.session ?? instrument.tradingHours?.sessions[0]?.name ?? "unspecified";
    const hours = instrument.tradingHours;
    if (!hours || hours.sessions.length === 0) {
      return {
        name: named,
        notes: ["trading hours not supplied — in-session status is not inferred from the session name"],
      };
    }
    const now = minutesInZone(asOf, hours.timezone);
    if (now === undefined) {
      return {
        name: named,
        notes: [`timezone ${hours.timezone} could not be resolved — in-session not inferred`],
      };
    }
    const windows = hours.sessions.flatMap((s) => {
      const open = parseHm(s.open);
      const close = parseHm(s.close);
      return open === undefined || close === undefined ? [] : [{ name: s.name, open, close }];
    });
    if (windows.length === 0) {
      return {
        name: named,
        notes: ["trading hours present but no valid HH:MM windows — in-session not inferred"],
      };
    }
    const openNow = windows.filter((s) => inWindow(now, s.open, s.close));
    const name = openNow[0]?.name ?? named;
    return {
      name,
      inSession: openNow.length > 0,
      notes:
        openNow.length > 0
          ? [`inside ${openNow.map((s) => s.name).join(", ")}`]
          : ["outside listed sessions"],
    };
  }
}

function parseHm(value: string): number | undefined {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) {
    return undefined;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) {
    return undefined;
  }
  return hour * 60 + minute;
}

function inWindow(now: number, open: number, close: number): boolean {
  if (open === close) {
    return true;
  }
  if (open < close) {
    return now >= open && now < close;
  }
  return now >= open || now < close;
}

function minutesInZone(asOf: Date, timeZone: string): number | undefined {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(asOf);
    const hour = Number(parts.find((p) => p.type === "hour")?.value);
    const minute = Number(parts.find((p) => p.type === "minute")?.value);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
      return undefined;
    }
    return hour * 60 + minute;
  } catch {
    return undefined;
  }
}
