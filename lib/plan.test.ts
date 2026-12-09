import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { ALL_TRACKS, ORIGINAL_PLAN, SUNDAY_TEMPLATE, dailyBudget, isPlanOver, planEnd, planFromSetting, planMinutes, planPhase, planWeek, programWeeks, sundayTemplate, type PlanConfig } from "./plan";
import { DAILY_BUDGET, PROGRAM_START, phaseFor, programEnd, type Phase } from "./program";
import { buildToday, type QueueItem } from "./queue";
import type { Track } from "./types";

const original: PlanConfig = { startDate: PROGRAM_START, ...ORIGINAL_PLAN };
const PHASES: Phase[] = ["REACTIVATE", "BUILD", "PERFORM", "KEEP_WARM"];
const total = (b: Record<string, number>) => Object.values(b).reduce((n, m) => n + m, 0);

describe("the original plan is unchanged", () => {
  it("has the same budgets, Sunday template, phases and end date as before", () => {
    for (const phase of PHASES) expect(dailyBudget(original, phase)).toEqual(DAILY_BUDGET[phase]);
    expect(sundayTemplate(original)).toEqual(SUNDAY_TEMPLATE);
    for (let week = 1; week <= programWeeks(original); week++) expect(planPhase(week, programWeeks(original))).toBe(phaseFor(week));
    expect(planEnd(original)).toBe(programEnd(PROGRAM_START));
  });

  it("is what a setting without its own values means", () => {
    expect(planFromSetting(null)).toEqual(original);
    expect(planFromSetting({ startDate: new Date(`${PROGRAM_START}T00:00:00Z`), tracks: [] })).toEqual(original);
  });
});

describe("a plan of your own", () => {
  const dsaOnly: PlanConfig = { startDate: "2026-12-10", days: 30, tracks: ["DSA"], weekdayMinutes: 180, sundayMinutes: 360 };

  it("gives a left-out track's time to the kept ones and scales the day to your hours", () => {
    for (const phase of ["REACTIVATE", "BUILD", "PERFORM"] as const) {
      const b = dailyBudget(dsaOnly, phase);
      expect(b.HLD + b.LLD + b.WEBDEV + b.AI + b.CAREER).toBe(0);
      expect(Math.abs(total(b) - 180)).toBeLessThanOrEqual(5);
      expect(b.CARDS).toBe(15);
    }
    const two = dailyBudget({ ...dsaOnly, tracks: ["DSA", "HLD"], weekdayMinutes: 360 }, "BUILD");
    // Same proportion between the kept tracks as in the original plan (105 : 45)
    expect(two.DSA / two.HLD).toBeCloseTo(105 / 45, 1);
    expect(total(two)).toBe(360);
  });

  it("keeps Sunday's contest with DSA only, and rests on Sunday when asked", () => {
    expect(sundayTemplate(dsaOnly).CONTEST).toBe(45);
    expect(sundayTemplate({ ...dsaOnly, tracks: ["AI"] }).CONTEST).toBe(0);
    expect(total(sundayTemplate({ ...dsaOnly, tracks: ["AI"] }))).toBeCloseTo(360, -1);
    expect(total(sundayTemplate({ ...dsaOnly, sundayMinutes: 0 }))).toBe(0);
  });

  it("gives career weekday time when Sundays are off", () => {
    const plan: PlanConfig = { ...dsaOnly, tracks: ["DSA", "CAREER"], sundayMinutes: 0 };
    expect(dailyBudget(plan, "BUILD").CAREER).toBeGreaterThan(0);
  });

  it("scales phases to the program's length", () => {
    expect(programWeeks(dsaOnly)).toBe(5);
    expect([1, 2, 3, 4, 5].map((w) => planPhase(w, 5))).toEqual(["BUILD", "BUILD", "BUILD", "BUILD", "PERFORM"]);
    expect([1, 2, 3, 6, 7, 8].map((w) => planPhase(w, 8))).toEqual(["REACTIVATE", "REACTIVATE", "BUILD", "BUILD", "PERFORM", "PERFORM"]);
    expect(planWeek(addDays(dsaOnly.startDate, 100), dsaOnly)).toBe(5);
    expect(isPlanOver(addDays(dsaOnly.startDate, 29), dsaOnly)).toBe(false);
    expect(isPlanOver(addDays(dsaOnly.startDate, 30), dsaOnly)).toBe(true);
  });

  it("counts the time the plan offers", () => {
    // 2026-12-10 is a Thursday: 30 days hold 4 Sundays
    expect(planMinutes(dsaOnly)).toBe(26 * 180 + 4 * 360);
  });
});

describe("Today follows your plan", () => {
  const item = (id: string, track: Track, est = 30, mode: "DESK" | "COMMUTE" = "DESK"): QueueItem => ({
    id,
    track,
    kind: track === "DSA" ? "PROBLEM" : mode === "COMMUTE" ? "WATCH" : "HANDS_ON",
    mode,
    estMinutes: est,
    order: Number(id.replace(/\D/g, "")),
    status: "TODO",
    completedOn: null,
    availableOn: null,
    afterId: null,
    pattern: "Arrays",
  });
  const items = ALL_TRACKS.flatMap((t) => Array.from({ length: 30 }, (_, i) => item(`${t}${i}`, t)));
  const tracksOf = (date: string, plan: Partial<PlanConfig>) =>
    new Set(
      buildToday({ date, startDate: "2026-12-10", items, reviews: [], plan })
        .sections.flatMap((s) => s.entries)
        .map((e) => items.find((i) => i.id === e.id)!.track)
    );

  it("serves only the plan's tracks, on weekdays and Sundays", () => {
    expect([...tracksOf("2026-12-11", { tracks: ["DSA"], days: 30 })]).toEqual(["DSA"]);
    expect([...tracksOf("2026-12-13", { tracks: ["AI", "WEBDEV"], days: 30 })].sort()).toEqual(["AI", "WEBDEV"]);
  });

  it("fills the day without DSA: its time goes to the kept tracks", () => {
    const today = buildToday({ date: "2026-12-11", startDate: "2026-12-10", items, reviews: [], plan: { tracks: ["AI"], weekdayMinutes: 120, days: 30 } });
    const minutes = today.sections.flatMap((s) => s.entries).reduce((n, e) => n + e.estMinutes, 0);
    expect(minutes).toBeGreaterThanOrEqual(90);
    expect(minutes).toBeLessThanOrEqual(120);
    expect(today.sections.some((s) => s.key === "dsa")).toBe(false);
  });

  it("rests on Sunday when the plan keeps Sundays free, and has no contest without DSA", () => {
    const rest = buildToday({ date: "2026-12-13", startDate: "2026-12-10", items, reviews: [], plan: { tracks: ["DSA"], sundayMinutes: 0, days: 30 } });
    expect(rest.sections.map((s) => s.key)).toEqual(["rest"]);
    const noDsa = buildToday({ date: "2026-12-13", startDate: "2026-12-10", items, reviews: [], plan: { tracks: ["HLD"], days: 30 } });
    expect(noDsa.sections.some((s) => s.key === "contest")).toBe(false);
  });

  it("reports the plan's length", () => {
    expect(buildToday({ date: "2026-12-11", startDate: "2026-12-10", items, reviews: [], plan: { days: 30 } }).days).toBe(30);
  });

  it("treats Study work as extra: it doesn't fill today's budget", () => {
    const plan = { tracks: ["AI" as Track], weekdayMinutes: 120, days: 30 };
    const before = buildToday({ date: "2026-12-11", startDate: "2026-12-10", items, reviews: [], plan });
    const planned = before.sections.flatMap((s) => s.entries).map((e) => e.id);
    // Finish five AI items in Study today
    const studied = items.map((i) => (["AI0", "AI1", "AI2", "AI3", "AI4"].includes(i.id) ? { ...i, status: "DONE" as const, completedOn: "2026-12-11", studyDone: true } : i));
    const after = buildToday({ date: "2026-12-11", startDate: "2026-12-10", items: studied, reviews: [], plan });
    const entries = after.sections.flatMap((s) => s.entries);
    expect(entries.some((e) => ["AI0", "AI1", "AI2", "AI3", "AI4"].includes(e.id))).toBe(false);
    // Still a full plan of new items
    expect(entries.length).toBe(planned.length);
    expect(entries.every((e) => !e.done)).toBe(true);
  });
});
