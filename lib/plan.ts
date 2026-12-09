import { addDays, diffDays, fromDbDate, type ISODate } from "./dates";
import { DAILY_BUDGET, PROGRAM_DAYS, PROGRAM_START, type Phase } from "./program";
import type { Track } from "./types";

/**
 * A user's auto-planned program (Setting: startDate, programDays, tracks, weekdayMinutes, sundayMinutes).
 * Pure. The planner (lib/queue.ts) reads its phases and budgets from here.
 *
 * Every number derives from the original owner's plan (lib/program.ts DAILY_BUDGET, SUNDAY_TEMPLATE):
 * a track you leave out gives its minutes to the tracks you kept, in proportion, and the whole day is
 * scaled to your hours. With the original plan (all tracks, 111 days, 6 h / 12 h) every function returns
 * exactly the original constants, so that plan behaves as it always has.
 */

export const ALL_TRACKS: Track[] = ["DSA", "HLD", "LLD", "WEBDEV", "AI", "CAREER"];

export interface PlanConfig {
  startDate: ISODate;
  /** Program length in days (day 1 = startDate) */
  days: number;
  /** Tracks the planner serves; at least one */
  tracks: Track[];
  /** Mon–Sat minutes per day */
  weekdayMinutes: number;
  /** Sunday minutes; 0 makes Sunday a rest day */
  sundayMinutes: number;
}

/** Bounds for the onboarding form (and its server-side validation). */
export const PLAN_LIMITS = {
  days: { min: 14, max: 365 },
  weekdayMinutes: { min: 30, max: 720 },
  sundayMinutes: { min: 0, max: 840 },
} as const;

/** The original owner's plan; also what any setting without its own values means. */
export const ORIGINAL_PLAN: Omit<PlanConfig, "startDate"> = { days: PROGRAM_DAYS, tracks: ALL_TRACKS, weekdayMinutes: 360, sundayMinutes: 720 };

/** Sunday template minutes of the original 12-hour plan (Features §6). */
export const SUNDAY_TEMPLATE = { CONTEST: 90, DSA: 90, LLD: 120, HLD: 90, WEBDEV: 90, AI: 90, CATCH_UP: 60, CAREER: 60, RETRO: 30 } as const;
export type SundayTemplate = Record<keyof typeof SUNDAY_TEMPLATE, number>;

export type DailyBudget = (typeof DAILY_BUDGET)[Phase];

const FULL_WEEKDAY = 360;
const FULL_SUNDAY = 720;
const round5 = (n: number) => Math.round(n / 5) * 5;

/** The plan stored in a Setting row (null fields fall back to the original plan). */
export function planFromSetting(
  setting: { startDate: Date; programDays?: number | null; tracks?: Track[] | null; weekdayMinutes?: number | null; sundayMinutes?: number | null } | null
): PlanConfig {
  if (!setting) return { startDate: PROGRAM_START, ...ORIGINAL_PLAN };
  return {
    startDate: fromDbDate(setting.startDate),
    days: setting.programDays ?? ORIGINAL_PLAN.days,
    tracks: setting.tracks?.length ? ALL_TRACKS.filter((t) => setting.tracks!.includes(t)) : ORIGINAL_PLAN.tracks,
    weekdayMinutes: setting.weekdayMinutes ?? ORIGINAL_PLAN.weekdayMinutes,
    sundayMinutes: setting.sundayMinutes ?? ORIGINAL_PLAN.sundayMinutes,
  };
}

export const programWeeks = (plan: Pick<PlanConfig, "days">) => Math.ceil(plan.days / 7);

/** The last stretch is Perform: two weeks (mocks, then the sweep), or one in a program under 6 weeks. */
export const performWeeks = (weeks: number) => (weeks >= 6 ? 2 : 1);

/** Last day of the program (inclusive). */
export const planEnd = (plan: Pick<PlanConfig, "startDate" | "days">): ISODate => addDays(plan.startDate, plan.days - 1);

/** 1-based day of the program; ≤ 0 before it starts. */
export const planDay = (date: ISODate, plan: Pick<PlanConfig, "startDate">) => diffDays(date, plan.startDate) + 1;

/** 1-based week, clamped to the program's weeks. */
export function planWeek(date: ISODate, plan: Pick<PlanConfig, "startDate" | "days">): number {
  return Math.min(programWeeks(plan), Math.max(1, Math.ceil(planDay(date, plan) / 7)));
}

/** After the last day: the lighter keep-warm plan. */
export const isPlanOver = (date: ISODate, plan: Pick<PlanConfig, "startDate" | "days">) => planDay(date, plan) > plan.days;

/** Getting back up to speed for 2 weeks (in a program of 6+ weeks), Build, then Perform. */
export function planPhase(week: number, weeks: number): Exclude<Phase, "KEEP_WARM"> {
  if (weeks >= 6 && week <= 2) return "REACTIVATE";
  if (week > weeks - performWeeks(weeks)) return "PERFORM";
  return "BUILD";
}

/**
 * Mon–Sat minutes per track for a phase. Tracks left out give their minutes to the kept ones in
 * proportion (evenly if the kept ones have none in this phase), then the day is scaled to the plan's
 * hours and rounded to 5. Due flashcards (CARDS) stay first in line.
 */
export function dailyBudget(plan: PlanConfig, phase: Phase): DailyBudget {
  const base = { ...DAILY_BUDGET[phase] };
  // Career tasks normally wait for Sunday's block; with Sunday off they need weekday time
  if (plan.sundayMinutes === 0 && plan.tracks.includes("CAREER") && base.CAREER === 0 && phase !== "KEEP_WARM") {
    base.CAREER = 30;
    base.DSA -= 30;
  }
  const kept = ALL_TRACKS.filter((t) => plan.tracks.includes(t));
  const dropped = ALL_TRACKS.filter((t) => !kept.includes(t)).reduce((n, t) => n + base[t], 0);
  const keptBase = kept.reduce((n, t) => n + base[t], 0);
  const scale = plan.weekdayMinutes / FULL_WEEKDAY;

  const out = { ...base, CARDS: round5(base.CARDS * scale) } as DailyBudget;
  for (const t of ALL_TRACKS) {
    if (!kept.includes(t)) {
      out[t] = 0;
      continue;
    }
    const share = keptBase > 0 ? base[t] / keptBase : 1 / kept.length;
    out[t] = round5((base[t] + dropped * share) * scale);
  }
  return out;
}

/**
 * Sunday blocks for the plan: the original 12-hour template, with left-out tracks' blocks given to the
 * kept ones in proportion (the contest goes with DSA), scaled to the plan's Sunday hours. All zero when
 * Sunday is a rest day.
 */
export function sundayTemplate(plan: PlanConfig): SundayTemplate {
  const scale = plan.sundayMinutes / FULL_SUNDAY;
  const t = { ...SUNDAY_TEMPLATE } as SundayTemplate;
  const kept = ALL_TRACKS.filter((x) => plan.tracks.includes(x));
  const dropped = ALL_TRACKS.filter((x) => !kept.includes(x)).reduce((n, x) => n + t[x], 0) + (kept.includes("DSA") ? 0 : t.CONTEST);
  const keptBase = kept.reduce((n, x) => n + t[x], 0);

  const out = { ...t } as SundayTemplate;
  out.CONTEST = kept.includes("DSA") ? round5(t.CONTEST * scale) : 0;
  out.CATCH_UP = round5(t.CATCH_UP * scale);
  out.RETRO = plan.sundayMinutes > 0 ? round5(t.RETRO * scale) : 0;
  for (const x of ALL_TRACKS) out[x] = kept.includes(x) ? round5((t[x] + (dropped * t[x]) / keptBase) * scale) : 0;
  return out;
}

/** Minutes the plan offers in total over its length (weekdays + Sundays), for the onboarding preview. */
export function planMinutes(plan: PlanConfig): number {
  let total = 0;
  for (let d = 0; d < plan.days; d++) {
    const date = addDays(plan.startDate, d);
    total += new Date(`${date}T00:00:00Z`).getUTCDay() === 0 ? plan.sundayMinutes : plan.weekdayMinutes;
  }
  return total;
}
