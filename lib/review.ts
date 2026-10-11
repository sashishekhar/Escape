import { addDays, type ISODate } from "./dates";
import type { Mode, Result, Track } from "./types";

export interface ReviewPlan {
  mode: Mode;
  /** Days between reviews; the first is counted from completion. */
  gaps: number[];
  estMinutes: number;
}

const FLASHCARD_MINUTES = 3;

/** Which spaced reviews (if any) follow a completed item (Features §4). */
export function planReviews(input: {
  track: Track;
  kind: string;
  result: Result;
  confidence: number;
  estMinutes: number;
}): ReviewPlan | null {
  const { track, kind, result, confidence, estMinutes } = input;

  if (track === "DSA") {
    if (result !== "CLEAN" || confidence <= 2) {
      return { mode: "DESK", gaps: [3, 7, 15], estMinutes };
    }
    if (confidence >= 4) return { mode: "COMMUTE", gaps: [21], estMinutes: FLASHCARD_MINUTES };
    return { mode: "COMMUTE", gaps: [7, 14], estMinutes: FLASHCARD_MINUTES };
  }

  if (track === "HLD" && kind === "RECALL") {
    const gaps = confidence <= 2 ? [2, 7, 14] : [7, 14];
    return { mode: "COMMUTE", gaps, estMinutes: 5 };
  }

  if (track === "LLD" && kind === "IMPLEMENT") return { mode: "DESK", gaps: [14], estMinutes: 15 };

  if ((track === "LLD" || track === "WEBDEV") && kind === "CONCEPT") {
    return { mode: "COMMUTE", gaps: [7], estMinutes: FLASHCARD_MINUTES };
  }

  return null;
}

export function isReviewSuccess(result: Result, confidence: number): boolean {
  return result === "CLEAN" && confidence >= 3;
}

/**
 * After finishing the review at `step`, the next one to schedule, or null when the plan is complete.
 * A failed review restarts the plan from its first gap.
 */
export function nextReview(
  gaps: number[],
  step: number,
  success: boolean,
  doneOn: ISODate
): { step: number; dueOn: ISODate } | null {
  const next = success ? step + 1 : 0;
  if (next >= gaps.length) return null;
  return { step: next, dueOn: addDays(doneOn, gaps[next]) };
}
