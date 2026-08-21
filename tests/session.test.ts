import { describe, expect, it } from "vitest";
import { SessionEngine } from "../src/index.js";

const asOf = new Date("2026-08-21T14:00:00.000Z");

describe("SessionEngine", () => {
  const engine = new SessionEngine();

  it("does not infer open/close from a session name alone", () => {
    const snap = engine.classify(asOf, { session: "London" });
    expect(snap.name).toBe("London");
    expect(snap.inSession).toBeUndefined();
    expect(snap.notes.join(" ")).toMatch(/not inferred/);
  });

  it("marks in-session only when explicit hours cover asOf", () => {
    const inside = engine.classify(asOf, {
      session: "London",
      tradingHours: {
        timezone: "Europe/London",
        sessions: [{ name: "London", open: "08:00", close: "16:30" }],
      },
    });
    expect(inside.inSession).toBe(true);
    expect(inside.name).toBe("London");

    const outside = engine.classify(asOf, {
      session: "London",
      tradingHours: {
        timezone: "Europe/London",
        sessions: [{ name: "London", open: "08:00", close: "12:00" }],
      },
    });
    expect(outside.inSession).toBe(false);
    expect(outside.notes.join(" ")).toMatch(/outside/);
  });

  it("handles overnight windows that wrap midnight", () => {
    const tokyo = engine.classify(asOf, {
      tradingHours: {
        timezone: "Asia/Tokyo",
        sessions: [{ name: "Tokyo overnight", open: "21:00", close: "06:00" }],
      },
    });
    expect(tokyo.inSession).toBe(true);
    expect(tokyo.name).toBe("Tokyo overnight");
  });

  it("treats identical open and close as a 24h window when hours are supplied", () => {
    const always = engine.classify(asOf, {
      tradingHours: {
        timezone: "UTC",
        sessions: [{ name: "crypto", open: "00:00", close: "00:00" }],
      },
    });
    expect(always.inSession).toBe(true);
  });

  it("does not invent in-session status for an unresolvable timezone or invalid clocks", () => {
    const badZone = engine.classify(asOf, {
      session: "Somewhere",
      tradingHours: {
        timezone: "Not/A_Zone",
        sessions: [{ name: "Somewhere", open: "08:00", close: "16:00" }],
      },
    });
    expect(badZone.inSession).toBeUndefined();
    expect(badZone.notes.join(" ")).toMatch(/could not be resolved/);

    const badClock = engine.classify(asOf, {
      session: "Broken",
      tradingHours: {
        timezone: "UTC",
        sessions: [{ name: "Broken", open: "25:00", close: "99:99" }],
      },
    });
    expect(badClock.inSession).toBeUndefined();
    expect(badClock.notes.join(" ")).toMatch(/no valid HH:MM/);
  });
});
