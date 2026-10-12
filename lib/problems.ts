import premium from "../seed/premium.json";

/**
 * LeetCode Premium problems, written up in the app (seed/premium.json) so solving one never needs
 * a subscription. Their items link to `/problems/<slug>` instead of leetcode.com. The statements are
 * paraphrased, with our own examples where they help.
 */
export interface Writeup {
  slug: string;
  /** LeetCode problem number, for searching discussions */
  number: number;
  title: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  statement: string[];
  examples: { input: string; output: string; note?: string }[];
  constraints: string[];
  /** C++ signature to code against */
  signature: string;
  followUp?: string[];
}

export const WRITEUPS = premium as Writeup[];

export const problemPath = (slug: string) => `/problems/${slug}`;

export function getWriteup(slug: string): Writeup | null {
  return WRITEUPS.find((w) => w.slug === slug) ?? null;
}
