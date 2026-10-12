import type { ISODate } from "./dates";

/**
 * Day modes (roadmap-v1 §1.3), stored in the existing `Setting.lowEnergyDates` list so no schema
 * change is needed: a plain date is Easy (as before), `date:off`, `date:interview` and
 * `date:normal` (an explicit Normal that overrides an automatic interview day) carry a suffix.
 */

export const DAY_MODES = ["NORMAL", "EASY", "OFF", "INTERVIEW"] as const;
export type DayMode = (typeof DAY_MODES)[number];

export const DAY_MODE_LABEL: Record<DayMode, string> = {
  NORMAL: "Normal",
  EASY: "Easy",
  OFF: "Off",
  INTERVIEW: "Interview",
};

const SUFFIX: Record<DayMode, string> = { NORMAL: ":normal", EASY: "", OFF: ":off", INTERVIEW: ":interview" };

function parse(entry: string): { date: ISODate; mode: DayMode } | null {
  const [date, suffix] = entry.split(":");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const mode = (Object.keys(SUFFIX) as DayMode[]).find((m) => SUFFIX[m] === (suffix ? `:${suffix}` : ""));
  return mode ? { date, mode } : null;
}

/** The mode you set for a date, or null if you didn't set one. */
export function explicitDayMode(entries: string[], date: ISODate): DayMode | null {
  for (const e of entries) {
    const p = parse(e);
    if (p?.date === date) return p.mode;
  }
  return null;
}

/**
 * Today's mode: what you set, else Interview when the pipeline has an interview round today
 * (zero decisions on the day itself), else Normal.
 */
export function resolveDayMode(entries: string[], date: ISODate, interviewToday: boolean): DayMode {
  return explicitDayMode(entries, date) ?? (interviewToday ? "INTERVIEW" : "NORMAL");
}

/** Replaces any entry for `date` with the new mode. */
export function withDayMode(entries: string[], date: ISODate, mode: DayMode): string[] {
  return [...entries.filter((e) => parse(e)?.date !== date), `${date}${SUFFIX[mode]}`];
}

/** Off and interview days you set: left out of the pace that projections use. */
export function restDays(entries: string[]): Set<ISODate> {
  const days = new Set<ISODate>();
  for (const e of entries) {
    const p = parse(e);
    if (p && (p.mode === "OFF" || p.mode === "INTERVIEW")) days.add(p.date);
  }
  return days;
}

export interface WarmupCandidate {
  id: string;
  title: string;
  url: string | null;
  pattern: string | null;
  difficulty: string | null;
  /** Result of the latest first-solve attempt */
  lastResult: string | null;
}

/**
 * Interview-day warm-up: problems you already solved cleanly, from your strongest patterns,
 * easiest first. Confidence, not new learning.
 */
export function pickWarmup(items: WarmupCandidate[], strength: Map<string, number>, count = 2): WarmupCandidate[] {
  const rank = { EASY: 0, MEDIUM: 1, HARD: 2 } as Record<string, number>;
  return items
    .filter((i) => i.lastResult === "CLEAN")
    .sort(
      (a, b) =>
        (rank[a.difficulty ?? "MEDIUM"] ?? 1) - (rank[b.difficulty ?? "MEDIUM"] ?? 1) ||
        (strength.get(b.pattern || "Other") ?? 0) - (strength.get(a.pattern || "Other") ?? 0) ||
        a.title.localeCompare(b.title)
    )
    .slice(0, count);
}
