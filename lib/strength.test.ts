import { describe, expect, it } from "vitest";
import { attemptScore, patternStrength, rankDsa, type StrengthAttempt } from "./strength";

const solve = (pattern: string, over: Partial<StrengthAttempt> = {}): StrengthAttempt => ({
  pattern,
  difficulty: "MEDIUM",
  result: "CLEAN",
  minutes: 25,
  confidence: 5,
  doneOn: "2026-10-16",
  ...over,
});

describe("attemptScore", () => {
  it("is 1 for a clean, on-time, confident solve and 0 for a slow, unsure fail", () => {
    expect(attemptScore(solve("x"))).toBe(1);
    expect(attemptScore(solve("x", { result: "FAILED", minutes: 10_000, confidence: 1 }))).toBeCloseTo(0, 2);
  });

  it("weighs result most, then speed against the difficulty target, then confidence", () => {
    expect(attemptScore(solve("x", { result: "HINTED" }))).toBeCloseTo(0.7);
    expect(attemptScore(solve("x", { minutes: 50 }))).toBeCloseTo(0.875); // 2× the 25-min medium target
    expect(attemptScore(solve("x", { difficulty: "HARD", minutes: 40 }))).toBe(1);
    expect(attemptScore(solve("x", { confidence: 3 }))).toBeCloseTo(0.875);
  });
});

describe("patternStrength", () => {
  it("averages each pattern's solves, grouping missing patterns as Other", () => {
    const s = patternStrength([solve("Graphs", { result: "FAILED", confidence: 1, minutes: 25 }), solve("Graphs"), solve("Trees"), solve("")]);
    expect(s.get("Graphs")).toBeCloseTo((0.25 + 1) / 2);
    expect(s.get("Trees")).toBe(1);
    expect(s.get("Other")).toBe(1);
  });

  it("only counts the latest five solves, so improvement shows", () => {
    const old = Array.from({ length: 5 }, (_, i) => solve("DP", { result: "FAILED", confidence: 1, doneOn: `2026-10-1${i}` }));
    const recent = Array.from({ length: 5 }, (_, i) => solve("DP", { doneOn: `2026-10-2${i}` }));
    expect(patternStrength([...old, ...recent]).get("DP")).toBe(1);
  });
});

describe("rankDsa", () => {
  let n = 0;
  const p = (pattern: string, over: { order?: number; diagnostic?: boolean } = {}) => ({ id: `p${++n}`, pattern, order: n * 10, ...over });

  it("serves every core problem before any bonus one, whatever the pattern", () => {
    const items = [p("Trie"), p("Trie", { priority: "STRETCH" } as object), p("Graphs"), p("Graphs"), p("Graphs")];
    const ranked = rankDsa(items as typeof items, new Map([["Graphs", 0.9]]));
    expect(ranked.at(-1)).toBe(items[1]);
  });

  it("keeps plain backlog order until something is logged", () => {
    const items = [p("B"), p("A"), p("B")];
    expect(rankDsa([...items].reverse(), new Map())).toEqual(items);
  });

  it("serves the weakest pattern first after two failed graphs", () => {
    const items = [p("Arrays"), p("Arrays"), p("Graphs"), p("Graphs"), p("Trees")];
    const strength = patternStrength([
      solve("Graphs", { result: "FAILED", confidence: 1, minutes: 60 }),
      solve("Graphs", { result: "FAILED", confidence: 2, minutes: 45 }),
      solve("Arrays"),
      solve("Trees"),
    ]);
    const ranked = rankDsa(items, strength);
    expect(ranked[0].pattern).toBe("Graphs");
    // Weak patterns get two per round, then the others take turns in backlog order
    expect(ranked.map((i) => i.pattern)).toEqual(["Graphs", "Graphs", "Arrays", "Trees", "Arrays"]);
  });

  it("treats untested patterns as middling, ahead of strong ones", () => {
    const items = [p("Strong"), p("New")];
    expect(rankDsa(items, new Map([["Strong", 0.9]])).map((i) => i.pattern)).toEqual(["New", "Strong"]);
  });

  it("puts problems you pinned first, then diagnostics, before any ranking", () => {
    const weak = p("Weak");
    const diagnostic = p("Strong", { diagnostic: true });
    const pinned = p("Strong", { order: -20 });
    const ranked = rankDsa([weak, diagnostic, pinned], new Map([["Weak", 0.1], ["Strong", 0.9]]));
    expect(ranked).toEqual([pinned, diagnostic, weak]);
  });
});
