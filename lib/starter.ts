import { randomUUID } from "node:crypto";
import type { Prisma } from "../generated/prisma/client";
import { buildSeedItems, type Seed } from "../prisma/seed-items";
import { addDays, toDbDate, type ISODate } from "./dates";

/**
 * The syllabus a new workspace starts with (a signup, or a demo before its sample progress is added).
 * It's the public curriculum from seed/*.json, minus anything about the original owner: their career
 * plan (seed/career.json) and the code walkthroughs of their own projects. In their place, generic
 * career tasks dated from this workspace's own start date. Pure: nothing is read from a database.
 *
 * Every workspace gets every track. The user's plan (Setting.tracks, lib/plan.ts) decides which ones the
 * auto-planner serves; the Study section shows them all.
 */

/** Seed items that are about the original owner rather than the curriculum. */
export function isPersonalSeed(seed: Pick<Seed, "track" | "kind" | "url" | "key">): boolean {
  if (seed.track === "CAREER") return true;
  if (seed.kind === "WALKTHROUGH") return true;
  return /walkthrough/i.test(seed.url ?? "") || /walkthrough/i.test(seed.key);
}

/** One-off career tasks by program week; weekly application tasks are added from week 3 (see careerTasks). */
const CAREER_TASKS: { week: number; title: string; estMinutes: number; hint?: string }[] = [
  { week: 1, title: "Tighten your resume for the roles you want (projects first, one line of impact each)", estMinutes: 90 },
  { week: 2, title: "LinkedIn: headline, about section, open to work", estMinutes: 45 },
  { week: 2, title: "GitHub: a profile README and your best 4 repos pinned", estMinutes: 45 },
  { week: 2, title: "Shortlist 30 companies that hire for your stack", estMinutes: 60, hint: "Track them in Jobs as you apply." },
  { week: 4, title: "Ask 3 people in your network for a referral", estMinutes: 30 },
  { week: 5, title: "Write a 2-minute 'tell me about yourself' and say it out loud", estMinutes: 30 },
];
const APPLY_FROM_WEEK = 3;

/** Keys of the generic career tasks; the original owner's come from seed/career.json as "career:<slug>" */
export const GENERIC_CAREER_PREFIX = "career:generic:";
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Generic career tasks for a program of `weeks` weeks starting `startDate`, each available from its week. */
export function careerTasks(startDate: ISODate, weeks: number): Omit<Seed, "order">[] {
  const tasks = CAREER_TASKS.filter((t) => t.week <= weeks).map((t) => ({ ...t }));
  for (let w = APPLY_FROM_WEEK; w <= weeks; w++) {
    tasks.push({ week: w, title: `Send 5+ applications (week ${w})`, estMinutes: 60, hint: "Log each one in Jobs." });
  }
  return tasks
    .sort((a, b) => a.week - b.week)
    .map((t) => ({
      // From the title (unique), so a plan change can re-date a task in place (lib/accounts.ts syncCareerTasks)
      key: `${GENERIC_CAREER_PREFIX}${slugify(t.title)}`,
      track: "CAREER" as const,
      kind: "TASK",
      title: t.title,
      mode: "DESK" as const,
      estMinutes: t.estMinutes,
      priority: "CORE" as const,
      availableOn: toDbDate(addDays(startDate, (t.week - 1) * 7)),
      hint: t.hint ?? null,
    }));
}

/**
 * The generic syllabus as rows for one workspace, parents before follow-ups (one createMany is fine:
 * Postgres checks the afterId self-references at the end of the statement). Ids are fresh every time.
 */
export function buildWorkspaceItems(
  workspaceId: string,
  startDate: ISODate,
  weeks: number,
  newId: () => string = randomUUID
): Prisma.ItemCreateManyInput[] {
  const kept: Seed[] = [];
  const keptKeys = new Set<string>();
  for (const seed of buildSeedItems()) {
    if (isPersonalSeed(seed)) continue;
    // Follow-ups of a dropped item go too
    if (seed.afterKey && !keptKeys.has(seed.afterKey)) continue;
    kept.push(seed);
    keptKeys.add(seed.key);
  }
  careerTasks(startDate, weeks).forEach((t, n) => kept.push({ ...t, order: n * 10 }));

  const idOf = new Map(kept.map((s) => [s.key, newId()]));
  return kept.map(({ afterKey, ...seed }) => ({
    ...seed,
    id: idOf.get(seed.key)!,
    workspaceId,
    afterId: afterKey ? idOf.get(afterKey)! : null,
  }));
}
