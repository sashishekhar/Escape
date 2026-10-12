import { describe, expect, it } from "vitest";
import { isReviewSuccess, nextReview, planReviews, weakBefore } from "./review";

const dsa = { track: "DSA" as const, kind: "PROBLEM", estMinutes: 35 };

describe("planReviews", () => {
  it("schedules timed re-solves for DSA problems that needed hints or failed", () => {
    expect(planReviews({ ...dsa, result: "HINTED", confidence: 4 })).toEqual({ mode: "DESK", gaps: [3, 7, 15], estMinutes: 35 });
    expect(planReviews({ ...dsa, result: "FAILED", confidence: 1 })?.mode).toBe("DESK");
  });

  it("treats a clean solve with low confidence as needing re-solves", () => {
    expect(planReviews({ ...dsa, result: "CLEAN", confidence: 2 })?.gaps).toEqual([3, 7, 15]);
  });

  it("gives confident clean solves a single commute flashcard at +21 days", () => {
    expect(planReviews({ ...dsa, result: "CLEAN", confidence: 5 })).toEqual({ mode: "COMMUTE", gaps: [21], estMinutes: 3 });
  });

  it("follows a worked solution read on the commute with flashcards, never a desk re-solve", () => {
    const study = { ...dsa, kind: "STUDY", estMinutes: 10 };
    expect(planReviews({ ...study, result: "CLEAN", confidence: 4 })).toEqual({ mode: "COMMUTE", gaps: [7, 21], estMinutes: 3 });
    expect(planReviews({ ...study, result: "FAILED", confidence: 1 })).toEqual({ mode: "COMMUTE", gaps: [3, 10], estMinutes: 3 });
  });

  it("revises a DSA pattern block with flashcards through the program; a revision video has no review", () => {
    const revise = { ...dsa, kind: "REVISE", estMinutes: 25 };
    expect(planReviews({ ...revise, result: "CLEAN", confidence: 4 })).toEqual({ mode: "COMMUTE", gaps: [7, 21, 45], estMinutes: 3 });
    expect(planReviews({ ...revise, result: "HINTED", confidence: 2 })?.gaps).toEqual([3, 10, 25]);
    expect(planReviews({ ...dsa, kind: "WATCH", result: "CLEAN", confidence: 4 })).toBeNull();
  });

  it("gives HLD recalls flashcards, tighter when confidence is low", () => {
    const base = { track: "HLD" as const, kind: "RECALL", result: "CLEAN" as const, estMinutes: 30 };
    expect(planReviews({ ...base, confidence: 4 })?.gaps).toEqual([7, 14]);
    expect(planReviews({ ...base, confidence: 2 })?.gaps).toEqual([2, 7, 14]);
  });

  it("does not review watch-only items or career tasks", () => {
    expect(planReviews({ track: "HLD", kind: "WATCH", result: "CLEAN", confidence: 3, estMinutes: 45 })).toBeNull();
    expect(planReviews({ track: "CAREER", kind: "TASK", result: "CLEAN", confidence: 3, estMinutes: 60 })).toBeNull();
  });
});

describe("nextReview", () => {
  it("advances through the gaps on success (+3, +10, +25 days overall)", () => {
    expect(nextReview([3, 7, 15], 0, true, "2026-10-22")).toEqual({ step: 1, dueOn: "2026-10-29" });
    expect(nextReview([3, 7, 15], 1, true, "2026-10-29")).toEqual({ step: 2, dueOn: "2026-11-13" });
  });

  it("finishes after the last step", () => {
    expect(nextReview([3, 7, 15], 2, true, "2026-11-13")).toBeNull();
  });

  it("restarts from the first gap on failure", () => {
    expect(nextReview([3, 7, 15], 2, false, "2026-11-13")).toEqual({ step: 0, dueOn: "2026-11-16" });
  });

  it("counts only clean, reasonably confident reviews as successful", () => {
    expect(isReviewSuccess("CLEAN", 3)).toBe(true);
    expect(isReviewSuccess("CLEAN", 2)).toBe(false);
    expect(isReviewSuccess("HINTED", 5)).toBe(false);
  });
});

describe("weakBefore", () => {
  const D = "2026-12-07";
  it("is weak when the latest result before today missed", () => {
    expect(weakBefore([{ result: "CLEAN", doneOn: "2026-11-01" }, { result: "HINTED", doneOn: "2026-11-20" }], D)).toBe(true);
    expect(weakBefore([{ result: "FAILED", doneOn: "2026-11-01" }, { result: "CLEAN", doneOn: "2026-11-20" }], D)).toBe(false);
    expect(weakBefore([], D)).toBe(false);
  });

  it("isn't weak once attempted today, so a rematch failed today doesn't come straight back", () => {
    expect(weakBefore([{ result: "FAILED", doneOn: "2026-11-20" }, { result: "FAILED", doneOn: D }], D)).toBe(false);
  });
});
