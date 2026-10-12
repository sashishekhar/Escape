import type { ISODate } from "./dates";
import type { Result } from "./types";

/**
 * DSA pattern strength (roadmap-v1 §1.1, Features §3). Pure: the queue uses it to serve weak
 * patterns first, and Stats shows the same numbers, so what you see is what Today uses.
 */

/** Interview-pace targets per difficulty, in minutes. */
export const TARGET_MINUTES: Record<string, number> = { EASY: 15, MEDIUM: 25, HARD: 40 };

/** Only the latest few solves per pattern count, so getting better shows up quickly. */
export const RECENT_ATTEMPTS = 5;

/** Below this a pattern is "weak" and gets two problems per round instead of one. */
export const WEAK_BELOW = 0.5;

/** Patterns with no solves yet rank like a middling-weak one: untested is not strong. */
export const UNTESTED_STRENGTH = 0.5;

const RESULT_SCORE: Record<Result, number> = { CLEAN: 1, HINTED: 0.4, FAILED: 0 };

export interface StrengthAttempt {
  pattern: string | null;
  difficulty: string | null;
  result: Result;
  minutes: number;
  confidence: number;
  doneOn: ISODate;
}

/** 0–1 for one solve: half the result, a quarter speed against target, a quarter confidence. */
export function attemptScore(a: Pick<StrengthAttempt, "difficulty" | "result" | "minutes" | "confidence">): number {
  const target = TARGET_MINUTES[a.difficulty ?? "MEDIUM"] ?? TARGET_MINUTES.MEDIUM;
  const speed = Math.min(1, target / Math.max(1, a.minutes));
  const confidence = (Math.min(5, Math.max(1, a.confidence)) - 1) / 4;
  return 0.5 * RESULT_SCORE[a.result] + 0.25 * speed + 0.25 * confidence;
}

export const patternKey = (pattern: string | null | undefined) => pattern || "Other";

/** Strength per pattern (0–1): the mean score of its latest RECENT_ATTEMPTS solves. */
export function patternStrength(attempts: StrengthAttempt[]): Map<string, number> {
  const byPattern = new Map<string, StrengthAttempt[]>();
  for (const a of attempts) {
    const key = patternKey(a.pattern);
    byPattern.set(key, [...(byPattern.get(key) ?? []), a]);
  }
  const strength = new Map<string, number>();
  for (const [key, list] of byPattern) {
    const recent = [...list].sort((x, y) => y.doneOn.localeCompare(x.doneOn)).slice(0, RECENT_ATTEMPTS);
    strength.set(key, recent.reduce((n, a) => n + attemptScore(a), 0) / recent.length);
  }
  return strength;
}

export interface RankableItem {
  order: number;
  pattern?: string | null;
  diagnostic?: boolean;
  priority?: "CORE" | "STRETCH";
  kind?: string;
}

/**
 * Orders unstarted DSA problems:
 * 1. Problems you pinned (Move to top / Add as next give a negative order), in your order.
 * 2. Pattern revisions and week-1 diagnostics, in backlog order (revision, then its diagnostic), until done.
 * 3. The rest in rounds over patterns, weakest first: a weak pattern gives two problems per round,
 *    others one, each in backlog order. So weak patterns lead and repeat, without a week of only graphs.
 *    Core problems go through these rounds first, then bonus ones, so a pattern with few core
 *    problems never serves its bonus ones ahead of another pattern's core.
 * With no solves logged yet, this is plain backlog order.
 */
export function rankDsa<T extends RankableItem>(items: T[], strength: Map<string, number>): T[] {
  const byOrder = (a: T, b: T) => a.order - b.order;
  if (strength.size === 0) return [...items].sort(byOrder);

  const pinned = items.filter((i) => i.order < 0).sort(byOrder);
  const early = (i: T) => !!i.diagnostic || i.kind === "REVISE";
  const diagnostics = items.filter((i) => i.order >= 0 && early(i)).sort(byOrder);
  const rest = items.filter((i) => i.order >= 0 && !early(i)).sort(byOrder);
  const isBonus = (i: T) => i.priority === "STRETCH";
  return [...pinned, ...diagnostics, ...roundsByPattern(rest.filter((i) => !isBonus(i)), strength), ...roundsByPattern(rest.filter(isBonus), strength)];
}

function roundsByPattern<T extends RankableItem>(rest: T[], strength: Map<string, number>): T[] {
  const groups = new Map<string, T[]>();
  for (const i of rest) groups.set(patternKey(i.pattern), [...(groups.get(patternKey(i.pattern)) ?? []), i]);
  const strengthOf = (key: string) => strength.get(key) ?? UNTESTED_STRENGTH;
  // Weakest first; ties keep backlog order (the group's first problem)
  const patterns = [...groups.keys()].sort((a, b) => strengthOf(a) - strengthOf(b) || groups.get(a)![0].order - groups.get(b)![0].order);

  const rounds: T[] = [];
  while (patterns.some((p) => groups.get(p)!.length)) {
    for (const p of patterns) rounds.push(...groups.get(p)!.splice(0, strengthOf(p) < WEAK_BELOW ? 2 : 1));
  }
  return rounds;
}
