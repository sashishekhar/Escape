import { describe, expect, it } from "vitest";
import { isMockNote, isRealNote, mockNote, mockStats, pickMock, type MockCandidate } from "./mock";

const today = "2026-11-26";
let n = 0;
const c = (over: Partial<MockCandidate> = {}): MockCandidate => ({
  id: `p${++n}`, title: `P${n}`, url: null, pattern: "Arrays", difficulty: "MEDIUM", lastAttemptOn: "2026-11-01", ...over,
});

describe("mock notes", () => {
  it("tags and recognises mock attempts", () => {
    expect(mockNote("  two pointers  ")).toBe("[Mock] two pointers");
    expect(mockNote("")).toBe("[Mock]");
    expect(isMockNote("[Mock] x")).toBe(true);
    expect(isMockNote("plain")).toBe(false);
    expect(isMockNote(null)).toBe(false);
  });

  it("doesn't treat a bare mock tag as a note", () => {
    expect(isRealNote("[Mock]")).toBe(false);
    expect(isRealNote("[Mock] off by one")).toBe(true);
    expect(isRealNote(null)).toBe(false);
  });
});

describe("pickMock", () => {
  const first = () => 0.1;

  it("picks the right difficulty, only problems unseen for 14 days", () => {
    const recent = c({ lastAttemptOn: "2026-11-20" });
    const easy = c({ difficulty: "EASY" });
    const hard = c({ difficulty: "HARD" });
    const medium = c();
    expect(pickMock([recent, easy, hard, medium], "set", today, first)).toEqual([medium, recent]);
    expect(pickMock([recent, easy, medium], "single", today, first)).toEqual([medium]);
    expect(pickMock([recent, easy, hard], "single", today, first)).toEqual([hard]);
  });

  it("falls back to the longest-unseen problem when nothing is fresh", () => {
    const a = c({ lastAttemptOn: "2026-11-20" });
    const b = c({ lastAttemptOn: "2026-11-15" });
    expect(pickMock([a, b], "single", today, first)).toEqual([b]);
  });

  it("returns fewer when the pool is small", () => {
    expect(pickMock([], "set", today)).toEqual([]);
  });
});

describe("mockStats", () => {
  it("counts only mocks: clean rate and median time", () => {
    const s = mockStats([
      { note: "[Mock]", result: "CLEAN", minutes: 20 },
      { note: "[Mock] slow", result: "HINTED", minutes: 40 },
      { note: "[Mock]", result: "CLEAN", minutes: 30 },
      { note: "not a mock", result: "FAILED", minutes: 90 },
    ]);
    expect(s).toEqual({ count: 3, cleanRate: 2 / 3, medianMinutes: 30 });
    expect(mockStats([])).toEqual({ count: 0, cleanRate: null, medianMinutes: null });
  });
});
