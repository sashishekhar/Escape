import { describe, expect, it } from "vitest";
import { buildStudyTrack, studyTabs, type StudyAttemptInput, type StudyItemInput, type StudyReviewInput } from "./study";

const D = "2026-12-10";
const item = (id: string, over: Partial<StudyItemInput> = {}): StudyItemInput => ({
  id,
  track: "AI",
  kind: "WATCH",
  title: `Item ${id}`,
  url: null,
  pattern: "LLM fundamentals",
  difficulty: null,
  mode: "COMMUTE",
  estMinutes: 20,
  order: Number(id.replace(/\D/g, "")) * 10,
  priority: "CORE",
  status: "TODO",
  completedOn: null,
  afterId: null,
  hint: null,
  diagnostic: false,
  ...over,
});
const attempt = (itemId: string, over: Partial<StudyAttemptInput> = {}): StudyAttemptInput => ({
  itemId,
  reviewId: null,
  source: "STUDY",
  doneOn: D,
  minutes: 25,
  result: "CLEAN",
  note: null,
  ...over,
});

describe("Study track", () => {
  const items = [
    item("a1"),
    item("a2", { status: "DONE", completedOn: D }),
    item("a3", { status: "DONE", completedOn: "2026-12-01" }),
    item("a4", { pattern: "RAG", afterId: "a1", kind: "BUILD", mode: "DESK", title: "Build: RAG" }),
    item("a5", { pattern: "LLM fundamentals", priority: "STRETCH" }),
    item("w1", { track: "WEBDEV" }),
  ];
  const attempts = [attempt("a2", { note: "Tokens are not words" }), attempt("a3", { source: "PLAN", doneOn: "2026-12-01", minutes: 40 })];
  const reviews: StudyReviewInput[] = [
    { id: "r1", itemId: "a2", source: "STUDY", status: "PENDING", mode: "COMMUTE", dueOn: D, step: 0, total: 3, estMinutes: 5 },
    { id: "r2", itemId: "a3", source: "PLAN", status: "PENDING", mode: "COMMUTE", dueOn: D, step: 0, total: 3, estMinutes: 5 },
    { id: "r3", itemId: "a2", source: "STUDY", status: "PENDING", mode: "DESK", dueOn: "2026-12-09", step: 1, total: 3, estMinutes: 30 },
    { id: "r4", itemId: "a2", source: "STUDY", status: "PENDING", mode: "COMMUTE", dueOn: "2026-12-20", step: 0, total: 3, estMinutes: 5 },
  ];
  const t = buildStudyTrack({ track: "AI", date: D, items, attempts, reviews });

  it("groups the track's syllabus by section, in syllabus order", () => {
    expect(t.groups.map((g) => g.name)).toEqual(["LLM fundamentals", "RAG"]);
    expect(t.groups[0].rows.map((r) => r.id)).toEqual(["a1", "a2", "a3", "a5"]);
    expect(t.total).toBe(5);
    expect(t.done).toBe(2);
  });

  it("shares completion with the plan but knows where each item was finished", () => {
    const row = (id: string) => t.groups.flatMap((g) => g.rows).find((r) => r.id === id)!;
    expect(row("a2")).toMatchObject({ done: true, doneVia: "STUDY", undoable: true, lastNote: "Tokens are not words" });
    expect(row("a3")).toMatchObject({ done: true, doneVia: "PLAN", undoable: false, lastNote: null });
    expect(row("a4")).toMatchObject({ done: false, follows: "Item a1" });
  });

  it("points Continue at the first open core item, never locking anything", () => {
    expect(t.continueId).toBe("a1");
    const allDone = buildStudyTrack({ track: "AI", date: D, items: items.map((i) => (i.id === "a1" || i.id === "a4" ? { ...i, status: "DONE" as const } : i)), attempts, reviews });
    expect(allDone.continueId).toBe("a5");
  });

  it("counts only Study's own time, and only its own due cards and rematches", () => {
    expect(t.minutes).toBe(25);
    expect(t.minutesToday).toBe(25);
    expect(t.doneToday).toBe(1);
    expect(t.cardsDue).toBe(1);
    expect(t.rematches.map((r) => r.reviewId)).toEqual(["r3"]);
  });

  it("orders a DSA pattern as videos, revision, problems, worked solutions", () => {
    const dsa = [
      item("d1", { track: "DSA", pattern: "Graphs", kind: "REVISE" }),
      item("d2", { track: "DSA", pattern: "Graphs", kind: "PROBLEM" }),
      item("d9", { track: "DSA", pattern: "Graphs", kind: "WATCH" }),
      item("d12", { track: "DSA", pattern: "Graphs", kind: "STUDY" }),
    ];
    expect(buildStudyTrack({ track: "DSA", date: D, items: dsa, attempts: [], reviews: [] }).groups[0].rows.map((r) => r.id)).toEqual(["d9", "d1", "d2", "d12"]);
  });

  it("counts each tab's progress", () => {
    expect(studyTabs(items, ["AI", "WEBDEV"])).toEqual([
      { track: "AI", done: 2, total: 5 },
      { track: "WEBDEV", done: 0, total: 1 },
    ]);
  });
});
