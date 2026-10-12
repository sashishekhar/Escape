import cheatsheets from "../seed/cheatsheets.json";
import walkthroughs from "../seed/walkthroughs.json";

/**
 * WebDev reading in the app, at `/learn/<slug>` (no schema change: the content ships with the code).
 * - Cheat sheets (seed/cheatsheets.json): must-know facts, the most-asked interview questions with
 *   answers hidden until tapped, code to know, and traps. Read on the commute, revised by flashcards.
 * - Walkthroughs (seed/walkthroughs.json): your own projects' code, part by part: what's done and why,
 *   ending with interview questions answered in the first person.
 */
export interface GuideCode {
  lang: string;
  text: string;
  caption?: string;
}

export interface GuideSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  code?: GuideCode[];
  qa?: { q: string; a: string[]; code?: GuideCode }[];
}

export interface Guide {
  slug: string;
  title: string;
  kind: "CHEATSHEET" | "WALKTHROUGH";
  minutes: number;
  intro: string;
  sections: GuideSection[];
}

export const CHEATSHEETS = cheatsheets as Guide[];
export const WALKTHROUGHS = walkthroughs as Guide[];
export const GUIDES = [...CHEATSHEETS, ...WALKTHROUGHS];

export const guidePath = (slug: string) => `/learn/${slug}`;

export function getGuide(slug: string): Guide | null {
  return GUIDES.find((g) => g.slug === slug) ?? null;
}

/** "gymlog-walkthrough-2" → "gymlog-walkthrough": the parts of one project */
export const walkthroughProject = (slug: string) => slug.replace(/-\d+$/, "");
