import { describe, expect, it } from "vitest";
import { explicitDayMode, pickWarmup, resolveDayMode, restDays, withDayMode, type WarmupCandidate } from "./day-mode";

const D = "2026-11-05";

describe("day mode storage", () => {
  it("reads plain dates as Easy (the existing format) and suffixed ones as their mode", () => {
    const entries = ["2026-11-01", "2026-11-02:off", "2026-11-03:interview", "2026-11-04:normal"];
    expect(explicitDayMode(entries, "2026-11-01")).toBe("EASY");
    expect(explicitDayMode(entries, "2026-11-02")).toBe("OFF");
    expect(explicitDayMode(entries, "2026-11-03")).toBe("INTERVIEW");
    expect(explicitDayMode(entries, "2026-11-04")).toBe("NORMAL");
    expect(explicitDayMode(entries, D)).toBeNull();
    expect(explicitDayMode(["garbage", "2026-11-05:weird"], D)).toBeNull();
  });

  it("replaces a date's entry instead of stacking them", () => {
    let entries = withDayMode(["2026-11-01"], D, "OFF");
    entries = withDayMode(entries, D, "EASY");
    expect(entries).toEqual(["2026-11-01", D]);
    expect(withDayMode(entries, D, "NORMAL")).toEqual(["2026-11-01", `${D}:normal`]);
  });

  it("makes a day with an interview round an interview day, unless you said otherwise", () => {
    expect(resolveDayMode([], D, true)).toBe("INTERVIEW");
    expect(resolveDayMode([], D, false)).toBe("NORMAL");
    expect(resolveDayMode([`${D}:normal`], D, true)).toBe("NORMAL");
    expect(resolveDayMode([D], D, true)).toBe("EASY");
  });

  it("treats off and interview days as rest days for the pace", () => {
    expect(restDays(["2026-11-01", "2026-11-02:off", "2026-11-03:interview", "2026-11-04:normal"])).toEqual(
      new Set(["2026-11-02", "2026-11-03"])
    );
  });
});

describe("pickWarmup", () => {
  const c = (title: string, over: Partial<WarmupCandidate> = {}): WarmupCandidate => ({
    id: title, title, url: null, pattern: "Arrays", difficulty: "EASY", lastResult: "CLEAN", ...over,
  });

  it("picks clean solves, easiest first, then from the strongest patterns", () => {
    const strength = new Map([["Arrays", 0.9], ["Graphs", 0.3]]);
    const picks = pickWarmup(
      [c("Hard one", { difficulty: "HARD" }), c("Weak easy", { pattern: "Graphs" }), c("Failed", { lastResult: "FAILED" }), c("Strong easy")],
      strength
    );
    expect(picks.map((p) => p.title)).toEqual(["Strong easy", "Weak easy"]);
  });
});
