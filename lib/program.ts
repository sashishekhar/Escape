import { diffDays, type ISODate } from "./dates";

export const PROGRAM_START: ISODate = "2026-10-15";
export const PROGRAM_WEEKS = 8;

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

/** The 8 weeks are over: Today switches to the lighter keep-warm plan, every day including Sunday. */
export function isKeepWarm(date: ISODate, start: ISODate): boolean {
  return programDay(date, start) > PROGRAM_WEEKS * 7;
}

export function phaseFor(week: number): Phase {
  if (week <= 2) return "REACTIVATE";
  if (week <= 6) return "BUILD";
  return "PERFORM";
}

/** Mon–Sat desk minutes per bucket (Features §2). SD = HLD + LLD. */
export const WEEKDAY_DESK: Record<Phase, { DSA: number; SD: number; WEBDEV: number; CAREER: number }> = {
  REACTIVATE: { DSA: 120, SD: 45, WEBDEV: 15, CAREER: 0 },
  BUILD: { DSA: 90, SD: 60, WEBDEV: 20, CAREER: 10 },
  PERFORM: { DSA: 60, SD: 60, WEBDEV: 30, CAREER: 30 },
  // After the 8 weeks: stay sharp for interviews without the full load (roadmap-v1 §1.6)
  KEEP_WARM: { DSA: 75, SD: 30, WEBDEV: 0, CAREER: 0 },
};

export const COMMUTE_MINUTES = 180;
/** Max commute minutes spent on flashcard reviews before new content. */
export const FLASHCARD_CAP = 30;
/** Share of the DSA bucket that re-solves may take, so new problems keep flowing. */
export const DSA_REVIEW_SHARE = 0.6;
/** Don't watch more videos while this many follow-ups (recall/implement) are open. */
export const MAX_OPEN_FOLLOWUPS: Partial<Record<"HLD" | "LLD", number>> = { HLD: 3, LLD: 2 };
