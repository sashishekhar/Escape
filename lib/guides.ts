import cheatsheets from "../seed/cheatsheets.json";
import refreshers from "../seed/refreshers.json";
import walkthroughs from "../seed/walkthroughs.json";
import aiGuides from "../seed/ai-guides.json";

/**
 * WebDev reading in the app, at `/learn/<slug>` (no schema change: the content ships with the code).
 * - Cheat sheets (seed/cheatsheets.json): must-know facts, the most-asked interview questions with
 *   answers hidden until tapped, code to know, and traps. Read on the commute, revised by flashcards.
 * - Walkthroughs (seed/walkthroughs.json): your own projects' code, part by part: what's done and why,
 *   ending with interview questions answered in the first person.
 * - DSA refreshers (seed/refreshers.json): one per pattern, read at the desk before that pattern's
 *   problems: how to recognise it, tested C++ templates to re-type from memory, a self-test.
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
  /** "Go deeper": extra resources, rendered as links (AI guides) */
  links?: { title: string; url: string; by?: string; note?: string }[];
}

export interface Guide {
  slug: string;
  title: string;
  kind: "CHEATSHEET" | "WALKTHROUGH" | "REFRESHER";
  minutes: number;
  /** Refreshers: the DSA pattern it revises (exact seed/dsa.json pattern) and its desk block length */
  pattern?: string;
  deskMinutes?: number;
  intro: string;
  sections: GuideSection[];
}

export const CHEATSHEETS = cheatsheets as Guide[];
export const WALKTHROUGHS = walkthroughs as Guide[];
export const REFRESHERS = refreshers as Guide[];
/** AI engineering (seed/ai-guides.json): one per section of seed/ai.json, read after its resources */
export const AI_GUIDES = aiGuides as Guide[];
export const GUIDES = [...CHEATSHEETS, ...WALKTHROUGHS, ...REFRESHERS, ...AI_GUIDES];

export const guidePath = (slug: string) => `/learn/${slug}`;

export function getGuide(slug: string): Guide | null {
  return GUIDES.find((g) => g.slug === slug) ?? null;
}

/** "gymlog-walkthrough-2" → "gymlog-walkthrough": the parts of one project */
export const walkthroughProject = (slug: string) => slug.replace(/-\d+$/, "");
