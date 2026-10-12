import { addDays, type ISODate } from "./dates";

/**
 * Mock interviews (roadmap-v1 §1.4) are logged as ordinary attempts whose note starts with this tag,
 * so no schema change is needed. The tag keeps them out of estimate calibration and lets Stats count them.
 */
export const MOCK_TAG = "[Mock]";

export const isMockNote = (note: string | null | undefined) => !!note?.startsWith(MOCK_TAG);

/** A mock logged without a takeaway carries only the tag: not a note worth showing. */
export const isRealNote = (note: string | null | undefined): note is string => !!note && note.trim() !== MOCK_TAG;

/** Prisma filter for attempts that have a real note (not just the bare mock tag). */
export const REAL_NOTE = { AND: [{ note: { not: null } }, { NOT: { note: MOCK_TAG } }] };

export function mockNote(note: string | null | undefined): string {
  const rest = note?.trim();
  return rest ? `${MOCK_TAG} ${rest}` : MOCK_TAG;
}


export type MockKind = "single" | "set";

export const MOCK_SPEC: Record<MockKind, { count: number; minutes: number; difficulties: string[]; label: string }> = {
  single: { count: 1, minutes: 45, difficulties: ["MEDIUM", "HARD"], label: "1 problem · 45 min" },
  set: { count: 2, minutes: 60, difficulties: ["MEDIUM"], label: "2 mediums · 60 min" },
};

/** Not seen for this long, so it's a fresh test rather than recall. */
export const MOCK_FRESH_DAYS = 14;

export interface MockCandidate {
  id: string;
  title: string;
  url: string | null;
  pattern: string | null;
  difficulty: string | null;
  /** Last time you touched it (first solve, rematch or mock) */
  lastAttemptOn: ISODate | null;
}

/**
 * Random solved problems for a mock: right difficulty, not seen for 14+ days. Falls back to the
 * longest-unseen ones when there aren't enough fresh ones. `random` is injectable for tests.
 */
export function pickMock(pool: MockCandidate[], kind: MockKind, today: ISODate, random: () => number = Math.random): MockCandidate[] {
  const spec = MOCK_SPEC[kind];
  const eligible = pool.filter((p) => spec.difficulties.includes(p.difficulty ?? ""));
  const cutoff = addDays(today, -MOCK_FRESH_DAYS);
  const fresh = eligible.filter((p) => !p.lastAttemptOn || p.lastAttemptOn <= cutoff);
  const shuffled = [...fresh].map((p) => ({ p, k: random() })).sort((a, b) => a.k - b.k).map((x) => x.p);
  if (shuffled.length >= spec.count) return shuffled.slice(0, spec.count);
  const stale = eligible
    .filter((p) => !fresh.includes(p))
    .sort((a, b) => (a.lastAttemptOn ?? "").localeCompare(b.lastAttemptOn ?? ""));
  return [...shuffled, ...stale].slice(0, spec.count);
}

export interface MockStats {
  count: number;
  cleanRate: number | null;
  medianMinutes: number | null;
}

export function mockStats(attempts: { note: string | null; result: string; minutes: number }[]): MockStats {
  const mocks = attempts.filter((a) => isMockNote(a.note));
  if (!mocks.length) return { count: 0, cleanRate: null, medianMinutes: null };
  const minutes = mocks.map((m) => m.minutes).sort((a, b) => a - b);
  const mid = Math.floor(minutes.length / 2);
  return {
    count: mocks.length,
    cleanRate: mocks.filter((m) => m.result === "CLEAN").length / mocks.length,
    medianMinutes: minutes.length % 2 ? minutes[mid] : Math.round((minutes[mid - 1] + minutes[mid]) / 2),
  };
}
