import { addDays, type ISODate } from "./dates";
import { BUILD_KIND, CHEATSHEET_KIND, EXERCISE_KIND, READ_KIND, REVISE_KIND, STUDY_KIND, type Mode, type Result, type Track } from "./types";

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

  // A DSA revision block: recall the templates and when to use them on the phone, through the program
  if (track === "DSA" && kind === REVISE_KIND) {
    const gaps = result !== "CLEAN" || confidence <= 2 ? [3, 10, 25] : [7, 21, 45];
    return { mode: "COMMUTE", gaps, estMinutes: FLASHCARD_MINUTES };
  }
  // A revision video: the desk revision block that follows is what gets reviewed
  if (track === "DSA" && kind === "WATCH") return null;

  // A worked solution read on the commute: recall the idea later, on the phone
  if (track === "DSA" && kind === STUDY_KIND) {
    const gaps = result !== "CLEAN" || confidence <= 2 ? [3, 10] : [7, 21];
    return { mode: "COMMUTE", gaps, estMinutes: FLASHCARD_MINUTES };
  }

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

  // WebDev reading (cheat sheets, project walkthroughs): self-test flashcards that come back
  // through interview season, not just once
  if (track === "WEBDEV" && (kind === CHEATSHEET_KIND || kind === READ_KIND)) {
    const gaps = result !== "CLEAN" || confidence <= 2 ? [3, 10, 25] : [7, 21, 45];
    return { mode: "COMMUTE", gaps, estMinutes: 5 };
  }

  // A JS exercise: re-derive it on the phone; one that needed the solution comes back sooner
  if (track === "WEBDEV" && kind === EXERCISE_KIND) {
    const gaps = result !== "CLEAN" || confidence <= 2 ? [3, 10, 30] : [14, 45];
    return { mode: "COMMUTE", gaps, estMinutes: FLASHCARD_MINUTES };
  }

  // AI engineering: each section's guide is what gets revised (its videos, articles and papers feed it);
  // each build part comes back as "explain what you built and why", the story interviews ask for
  if (track === "AI" && kind === CHEATSHEET_KIND) {
    const gaps = result !== "CLEAN" || confidence <= 2 ? [3, 10, 25] : [7, 21, 45];
    return { mode: "COMMUTE", gaps, estMinutes: 5 };
  }
  if (track === "AI" && kind === BUILD_KIND) return { mode: "COMMUTE", gaps: [14, 45], estMinutes: FLASHCARD_MINUTES };
  if (track === "AI") return null;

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

/**
 * Week-8 sweep: is this problem weak as of `date`? Its latest result before today was FAILED or
 * HINTED, and it hasn't been attempted today. Judging by today's result would bring a rematch you
 * just failed straight back the same day.
 */
export function weakBefore(attempts: { result: Result; doneOn: ISODate }[], date: ISODate): boolean {
  if (attempts.some((a) => a.doneOn === date)) return false;
  const latest = attempts.filter((a) => a.doneOn < date).sort((a, b) => b.doneOn.localeCompare(a.doneOn))[0];
  return latest?.result === "FAILED" || latest?.result === "HINTED";
}
