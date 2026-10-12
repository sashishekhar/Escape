import { describe, expect, it } from "vitest";
import { buildRevisionSheet, type RevisionItem } from "./revision";

let n = 0;
const i = (over: Partial<RevisionItem>): RevisionItem => ({
  id: `i${++n}`, title: `Item ${n}`, track: "DSA", pattern: "Arrays", url: null, result: "CLEAN", note: null, ...over,
});

describe("buildRevisionSheet", () => {
  it("groups by track then pattern, misses first, and skips Career", () => {
    const sheet = buildRevisionSheet([
      i({ title: "B clean" }),
      i({ title: "A failed", result: "FAILED" }),
      i({ title: "Graph hinted", pattern: "Graphs", result: "HINTED" }),
      i({ title: "Graph failed", pattern: "Graphs", result: "FAILED" }),
      i({ title: "Design", track: "HLD", pattern: "Caching" }),
      i({ title: "Resume", track: "CAREER", pattern: null }),
    ]);
    expect(sheet.map((t) => t.track)).toEqual(["DSA", "HLD"]);
    const dsa = sheet[0];
    expect(dsa.weak).toBe(3);
    expect(dsa.patterns.map((p) => p.pattern)).toEqual(["Graphs", "Arrays"]);
    expect(dsa.patterns[0].items.map((x) => x.title)).toEqual(["Graph failed", "Graph hinted"]);
    expect(dsa.patterns[1].items.map((x) => x.title)).toEqual(["A failed", "B clean"]);
  });
});
