import type { Result, Track } from "./types";

/**
 * Week-8 revision sheet (roadmap-v1 §1.5): every item you've logged, one block per track, grouped by
 * pattern, with what went wrong first so the shaky ones get read first.
 */

export interface RevisionItem {
  id: string;
  title: string;
  track: Track;
  pattern: string | null;
  url: string | null;
  /** Latest result on this item, review or first solve */
  result: Result;
  /** Latest note you wrote for it, if any */
  note: string | null;
}

export interface RevisionTrack {
  track: Track;
  patterns: { pattern: string; items: RevisionItem[] }[];
  weak: number;
}

const TRACK_ORDER: Track[] = ["DSA", "HLD", "LLD", "WEBDEV", "AI", "CAREER"];
const RESULT_RANK: Record<Result, number> = { FAILED: 0, HINTED: 1, CLEAN: 2 };

export const isWeakResult = (r: Result) => r !== "CLEAN";

export function buildRevisionSheet(items: RevisionItem[]): RevisionTrack[] {
  return TRACK_ORDER.map((track) => {
    const own = items.filter((i) => i.track === track && i.track !== "CAREER");
    const groups = new Map<string, RevisionItem[]>();
    for (const i of own) {
      const key = i.pattern || "Other";
      groups.set(key, [...(groups.get(key) ?? []), i]);
    }
    const patterns = [...groups.entries()]
      .map(([pattern, list]) => ({
        pattern,
        items: list.sort((a, b) => RESULT_RANK[a.result] - RESULT_RANK[b.result] || a.title.localeCompare(b.title)),
      }))
      // Patterns with the most misses first
      .sort((a, b) => b.items.filter((i) => isWeakResult(i.result)).length - a.items.filter((i) => isWeakResult(i.result)).length || a.pattern.localeCompare(b.pattern));
    return { track, patterns, weak: own.filter((i) => isWeakResult(i.result)).length };
  }).filter((t) => t.patterns.length > 0);
}
