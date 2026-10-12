import premium from "../seed/premium.json";
import jsExercises from "../seed/js-exercises.json";
import study from "../seed/study.json";

/**
 * Problems written up in the app, so they never need leetcode.com. Two kinds:
 * - Premium (seed/premium.json): LeetCode Premium problems you solve yourself. Statement, examples,
 *   constraints and a C++ signature.
 * - Study (seed/study.json): important problems the 8 weeks have no desk time for. Read on the commute
 *   as worked solutions: the statement, then the key idea, steps, complexity, pitfalls and tested C++.
 * - JS exercises (seed/js-exercises.json): hands-on JavaScript for the weekday WebDev desk slot, with a
 *   solution behind the toggle and tests that run in the test suite.
 * Items link to `/problems/<slug>`. Statements are paraphrased, with our own examples where they help.
 */
export interface Writeup {
  slug: string;
  /** LeetCode problem number, for searching discussions (none for JS exercises) */
  number?: number;
  language?: "cpp" | "js";
  /** JS exercises: desk minutes */
  minutes?: number;
  title: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  statement: string[];
  examples: { input: string; output: string; note?: string }[];
  constraints: string[];
  /** C++ signature to code against (Premium) */
  signature?: string;
  followUp?: string[];
  /** Study write-ups only: */
  pattern?: string;
  idea?: string;
  approach?: string[];
  complexity?: string;
  pitfalls?: string[];
  /** Tested solution (C++, or JavaScript for JS exercises) */
  solution?: string;
  /** JS exercises: assertions run against the solution in prisma/seed-items.test.ts */
  tests?: string;
}

export const PREMIUM_WRITEUPS = premium as Writeup[];
export const STUDY_WRITEUPS = study as Writeup[];
export const JS_WRITEUPS = jsExercises as Writeup[];
export const WRITEUPS = [...PREMIUM_WRITEUPS, ...STUDY_WRITEUPS, ...JS_WRITEUPS];

export { EXERCISE_KIND, STUDY_KIND } from "./types";

export const problemPath = (slug: string) => `/problems/${slug}`;

export function getWriteup(slug: string): Writeup | null {
  return WRITEUPS.find((w) => w.slug === slug) ?? null;
}
