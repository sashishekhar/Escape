import { addDays, diffDays, type ISODate } from "./dates";

export const PROGRAM_START: ISODate = "2026-10-13";
/**
 * Program length in days. First 8 weeks (to Mon 7 Dec 2026), extended on 2 Dec to Sun 31 Jan 2027
 * (day 111) with the AI engineering track added. Weeks still run Tue–Mon, so week 16 is 6 days.
 */
export const PROGRAM_DAYS = 111;
export const PROGRAM_WEEKS = Math.ceil(PROGRAM_DAYS / 7);
/** The last two weeks are Perform: mocks, then the catch-up on every missed problem in the final week. */
export const PERFORM_WEEKS = 2;

/** Last day of the program for a start date (Stats projects against it). */
export function programEnd(start: ISODate): ISODate {
  return addDays(start, PROGRAM_DAYS - 1);
}

export type Phase = "REACTIVATE" | "BUILD" | "PERFORM" | "KEEP_WARM";

export const PHASE_LABEL: Record<Phase, string> = {
  REACTIVATE: "Get back up to speed",
  BUILD: "Build",
  PERFORM: "Perform",
  KEEP_WARM: "Keep warm",
};

/** 1-based day of the program; ≤ 0 before it starts. */
export function programDay(date: ISODate, start: ISODate): number {
  return diffDays(date, start) + 1;
}

/** 1-based week, clamped to [1, PROGRAM_WEEKS]. */
export function programWeek(date: ISODate, start: ISODate): number {
  const day = programDay(date, start);
  return Math.min(PROGRAM_WEEKS, Math.max(1, Math.ceil(day / 7)));
}

/** The program is over: Today switches to the lighter keep-warm plan, every day including Sunday. */
export function isKeepWarm(date: ISODate, start: ISODate): boolean {
  return programDay(date, start) > PROGRAM_DAYS;
}

export function phaseFor(week: number): Phase {
  if (week <= 2) return "REACTIVATE";
  if (week <= PROGRAM_WEEKS - PERFORM_WEEKS) return "BUILD";
  return "PERFORM";
}

/**
 * Mon–Sat minutes per track: one pool of 6 hours (Features §2), no commute or desk slots. CARDS is due
 * flashcards, first thing. Whatever a track can't use goes to DSA, then to the tracks that still have
 * work. Career tasks are weekly, so Sunday's Career block covers them until the Perform weeks.
 */
export const DAILY_BUDGET: Record<Phase, { CARDS: number; DSA: number; HLD: number; LLD: number; WEBDEV: number; AI: number; CAREER: number }> = {
  REACTIVATE: { CARDS: 30, DSA: 150, HLD: 60, LLD: 60, WEBDEV: 30, AI: 30, CAREER: 0 },
  BUILD: { CARDS: 30, DSA: 105, HLD: 45, LLD: 60, WEBDEV: 45, AI: 75, CAREER: 0 },
  // DSA's 120 includes the week-15 timed sets (60 min, Mon/Wed/Fri)
  PERFORM: { CARDS: 30, DSA: 120, HLD: 45, LLD: 45, WEBDEV: 30, AI: 60, CAREER: 30 },
  // After the program: stay sharp for interviews without the full load (roadmap-v1 §1.6). No new lectures.
  KEEP_WARM: { CARDS: 30, DSA: 75, HLD: 15, LLD: 15, WEBDEV: 0, AI: 30, CAREER: 0 },
};

/** Max minutes of due flashcards a day (more wait for tomorrow or Sunday's catch-up). */
export const FLASHCARD_CAP = 30;
/** Share of the DSA bucket that re-solves may take, so new problems keep flowing. */
export const DSA_REVIEW_SHARE = 0.6;
/** Don't start more videos (AI: more reading of any kind) while this many follow-ups (recall / implement / build) are open. */
export const MAX_OPEN_FOLLOWUPS: Partial<Record<"HLD" | "LLD" | "AI", number>> = { HLD: 3, LLD: 2, AI: 2 };
