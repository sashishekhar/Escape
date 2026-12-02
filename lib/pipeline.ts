import { addDays, diffDays, type ISODate } from "./dates";

/**
 * Interview pipeline (roadmap-v1 §1.2). No new table: an application is a CAREER `Item` with
 * kind APPLICATION. `title` = company · role, `url` = posting, `pattern` = stage,
 * `availableOn` = next step date, `hint` = notes, `createdAt` = applied on.
 * Applications never enter the study queue, backlogs or progress (see `isApplication`).
 */

export const APPLICATION_KIND = "APPLICATION";

export const STAGES = ["APPLIED", "OA", "ROUND_1", "ROUND_2", "ROUND_3", "ROUND_4", "OFFER", "REJECTED", "GHOSTED"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  APPLIED: "Applied",
  OA: "OA",
  ROUND_1: "Round 1",
  ROUND_2: "Round 2",
  ROUND_3: "Round 3",
  ROUND_4: "Round 4",
  OFFER: "Offer",
  REJECTED: "Rejected",
  GHOSTED: "No reply",
};

/** What the next-step date means at each stage. */
const NEXT_STEP: Record<Stage, string> = {
  APPLIED: "Follow up",
  OA: "OA due",
  ROUND_1: "Round 1",
  ROUND_2: "Round 2",
  ROUND_3: "Round 3",
  ROUND_4: "Round 4",
  OFFER: "Offer deadline",
  REJECTED: "",
  GHOSTED: "",
};

/** Weekly application target from week 3 (roadmap: 5+/week, ≥ 30 by 7 Dec). */
export const WEEKLY_TARGET = 5;
export const TOTAL_TARGET = 30;

export const isApplication = (i: { kind: string }) => i.kind === APPLICATION_KIND;

export function toStage(value: string | null | undefined): Stage {
  return (STAGES as readonly string[]).includes(value ?? "") ? (value as Stage) : "APPLIED";
}

/** Closed applications leave the active list and never show on Today. An offer stays active until accepted or declined. */
export function isActive(stage: Stage): boolean {
  return stage !== "REJECTED" && stage !== "GHOSTED";
}

/** One tap forward: Applied → OA → Round 1 … Round 4 → Offer. */
export function nextStage(stage: Stage): Stage | null {
  const ladder: Stage[] = ["APPLIED", "OA", "ROUND_1", "ROUND_2", "ROUND_3", "ROUND_4", "OFFER"];
  const i = ladder.indexOf(stage);
  return i >= 0 && i < ladder.length - 1 ? ladder[i + 1] : null;
}

export interface Application {
  id: string;
  title: string;
  url: string | null;
  stage: Stage;
  nextStepOn: ISODate | null;
  notes: string | null;
  appliedOn: ISODate;
}

export interface DueStep {
  application: Application;
  /** e.g. "OA due today", "Round 2 tomorrow", "Follow up was due 3 Nov" */
  label: string;
  /** Date already passed: shown in amber as a nudge to update it, never red */
  past: boolean;
}

const fmt = (d: ISODate) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Next steps for Today and the morning email: active applications with a step today, tomorrow, or already past. */
export function dueSteps(apps: Application[], today: ISODate): DueStep[] {
  const tomorrow = addDays(today, 1);
  return apps
    .filter((a) => isActive(a.stage) && a.nextStepOn && a.nextStepOn <= tomorrow)
    .sort((a, b) => a.nextStepOn!.localeCompare(b.nextStepOn!))
    .map((a) => {
      const what = NEXT_STEP[a.stage];
      const d = a.nextStepOn!;
      const label = d === today ? `${what} today` : d === tomorrow ? `${what} tomorrow` : `${what} was due ${fmt(d)}: update it`;
      return { application: a, label, past: d < today };
    });
}

/** An interview round (not an OA) is scheduled on this date: Today switches to interview mode. */
export function hasInterviewOn(apps: Application[], date: ISODate): boolean {
  return apps.some((a) => a.stage.startsWith("ROUND_") && a.nextStepOn === date);
}

/** Applications sent in the current program week (weeks run Tue–Mon from the start date), and overall. */
export function applicationCounts(apps: Application[], today: ISODate, startDate: ISODate) {
  // Not programWeek(): it stops at the last week, and "this week" would then count everything since then
  const weekStart = addDays(startDate, Math.max(0, Math.floor(diffDays(today, startDate) / 7)) * 7);
  const thisWeek = apps.filter((a) => diffDays(a.appliedOn, weekStart) >= 0 && a.appliedOn <= today).length;
  return { thisWeek, total: apps.length, weeklyTarget: WEEKLY_TARGET, totalTarget: TOTAL_TARGET };
}

/** Active first, soonest next step first (undated last); closed ones after, newest first. */
export function sortApplications(apps: Application[]): Application[] {
  const rank = (a: Application) => (isActive(a.stage) ? 0 : 1);
  return [...apps].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === 0
        ? (a.nextStepOn ?? "9999").localeCompare(b.nextStepOn ?? "9999") || b.appliedOn.localeCompare(a.appliedOn)
        : b.appliedOn.localeCompare(a.appliedOn))
  );
}

export function applicationTitle(company: string, role: string): string {
  return role.trim() ? `${company.trim()} · ${role.trim()}` : company.trim();
}
