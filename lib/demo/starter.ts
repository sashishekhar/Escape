import { randomUUID } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client";
import { buildSeedItems, type Seed } from "../../prisma/seed-items";
import { addDays, toDbDate, type ISODate } from "../dates";
import { APPLICATION_KIND } from "../pipeline";
import { planReviews } from "../review";
import { PROBLEM_KIND, type Result, type Track } from "../types";

/**
 * The starter workspace every demo begins with, and returns to on reset.
 *
 * - Content: the public syllabus from seed/*.json (the same curriculum the app ships with), minus
 *   anything about the owner: the owner's career plan (CAREER seed tasks) and the walkthroughs of the
 *   owner's own projects. Nothing is read from the owner's database.
 * - Progress: fictional and deterministic. The program started 20 days ago; a handful of items per track
 *   are done with made-up notes; spaced reviews follow from the real review planner; three fictional job
 *   applications. Dates are relative to the day the demo starts, so it always looks mid-program.
 * - Ids are fresh on every build (not deterministic), so anything a visitor queued before a reset (an
 *   offline log, a timer) can't land on the new rows.
 */

export const DEMO_START_DAYS_AGO = 20;

/** How many items per track start out done (in syllabus order, respecting follow-up chains). */
const DONE_PER_TRACK: Partial<Record<Track, number>> = { DSA: 12, HLD: 4, LLD: 4, WEBDEV: 4, AI: 4 };

const NOTES = [
  "Draw the example first. The invariant only became obvious on paper.",
  "Brute force first, then spotted the repeated work and cached it.",
  "Off-by-one on the window bounds again: check the shrink condition before updating the answer.",
  "Explained it out loud in under two minutes. Good sign.",
  "Needed the hint about sorting first. Re-solve without it.",
  "Trade-off to remember: simpler design first, then name what breaks at 10x load.",
];

/** Results by position: mostly clean, a few hinted, one miss, so every review path shows up. */
const RESULTS: Result[] = ["CLEAN", "CLEAN", "HINTED", "CLEAN", "CLEAN", "FAILED", "CLEAN", "HINTED", "CLEAN", "CLEAN", "CLEAN", "HINTED"];

const FICTIONAL_CAREER_TASKS = [
  { title: "Tighten the resume's project section (impact first, one line each)", estMinutes: 60 },
  { title: "Write a 2-minute 'tell me about yourself' and say it out loud", estMinutes: 30 },
  { title: "Shortlist 10 companies that hire remotely for this stack", estMinutes: 45 },
];

/** Fictional companies only. */
const APPLICATIONS = [
  { company: "Lumenfield Labs", role: "Frontend Engineer", stage: "ROUND_1", appliedDaysAgo: 9, nextStepIn: 1, notes: "Round 1: live coding, 45 min. Revise arrays and hash maps." },
  { company: "Quarrybyte", role: "Full-stack Developer", stage: "APPLIED", appliedDaysAgo: 4, nextStepIn: 3, notes: null },
  { company: "Bluefin Health", role: "Software Engineer", stage: "REJECTED", appliedDaysAgo: 15, nextStepIn: null, notes: "Rejected after the OA. Ask for feedback." },
];

/** Seed items that are about the owner rather than the curriculum. */
export function isPersonalSeed(seed: Pick<Seed, "track" | "kind" | "url" | "key">): boolean {
  if (seed.track === "CAREER") return true;
  if (seed.kind === "WALKTHROUGH") return true;
  return /walkthrough/i.test(seed.url ?? "") || /walkthrough/i.test(seed.key);
}

export interface Starter {
  items: Prisma.ItemCreateManyInput[];
  attempts: Prisma.AttemptCreateManyInput[];
  reviews: Prisma.ReviewCreateManyInput[];
  setting: Prisma.SettingCreateManyInput;
}

const at = (date: ISODate, minute: number) => new Date(new Date(`${date}T04:30:00Z`).getTime() + minute * 60_000);

export function buildStarter(workspaceId: string, today: ISODate, newId: () => string = randomUUID): Starter {
  const startDate = addDays(today, -DEMO_START_DAYS_AGO);

  // Curriculum without the owner's material; follow-ups of a dropped item go too
  const kept: Seed[] = [];
  const keptKeys = new Set<string>();
  for (const seed of buildSeedItems()) {
    if (isPersonalSeed(seed)) continue;
    if (seed.afterKey && !keptKeys.has(seed.afterKey)) continue;
    kept.push(seed);
    keptKeys.add(seed.key);
  }

  const idOf = new Map(kept.map((s) => [s.key, newId()]));
  const items: Prisma.ItemCreateManyInput[] = kept.map(({ afterKey, ...seed }) => ({
    ...seed,
    id: idOf.get(seed.key)!,
    workspaceId,
    afterId: afterKey ? idOf.get(afterKey)! : null,
  }));

  // Fictional career tasks and applications in place of the owner's
  const careerOrder = Math.max(0, ...items.filter((i) => i.track === "CAREER").map((i) => i.order)) + 10;
  FICTIONAL_CAREER_TASKS.forEach((t, n) =>
    items.push({
      id: newId(),
      workspaceId,
      key: `demo:career:${n + 1}`,
      track: "CAREER",
      kind: "TASK",
      title: t.title,
      mode: "DESK",
      estMinutes: t.estMinutes,
      order: careerOrder + n * 10,
    })
  );
  APPLICATIONS.forEach((a, n) =>
    items.push({
      id: newId(),
      workspaceId,
      key: `demo:app:${n + 1}`,
      track: "CAREER",
      kind: APPLICATION_KIND,
      title: `${a.company} · ${a.role}`,
      pattern: a.stage,
      mode: "DESK",
      estMinutes: 30,
      order: 0,
      availableOn: a.nextStepIn === null ? null : toDbDate(addDays(today, a.nextStepIn)),
      hint: a.notes,
      createdAt: at(addDays(today, -a.appliedDaysAgo), 0),
    })
  );

  // Progress: the first few items of each track, parents before their follow-ups, spread over the past days
  const days = DEMO_START_DAYS_AGO - 1;
  const done: { item: Prisma.ItemCreateManyInput; doneOn: ISODate }[] = [];
  for (const [track, n] of Object.entries(DONE_PER_TRACK) as [Track, number][]) {
    const picked: Prisma.ItemCreateManyInput[] = [];
    const doneIds = new Set<string>();
    const sorted = items.filter((i) => i.track === track && i.kind !== APPLICATION_KIND).sort((a, b) => a.order - b.order);
    for (const item of sorted) {
      if (picked.length >= n) break;
      if (item.afterId && !doneIds.has(item.afterId)) continue;
      doneIds.add(item.id!);
      picked.push(item);
    }
    // Spread over the program so far, ending yesterday; a follow-up never lands before its parent
    picked.forEach((item, k) => done.push({ item, doneOn: addDays(startDate, 1 + Math.floor((k * days) / picked.length)) }));
  }

  const attempts: Prisma.AttemptCreateManyInput[] = [];
  const reviews: Prisma.ReviewCreateManyInput[] = [];
  done.forEach(({ item, doneOn }, n) => {
    const result = RESULTS[n % RESULTS.length];
    const confidence = result === "CLEAN" ? 4 : result === "HINTED" ? 3 : 2;
    const minutes = Math.max(5, Math.round(item.estMinutes * (result === "CLEAN" ? 0.9 : 1.3)));
    item.status = "DONE";
    item.completedOn = toDbDate(doneOn);
    attempts.push({
      id: newId(),
      workspaceId,
      itemId: item.id!,
      doneOn: toDbDate(doneOn),
      result,
      minutes,
      confidence,
      note: item.kind === PROBLEM_KIND || n % 2 === 0 ? NOTES[n % NOTES.length] : null,
      createdAt: at(doneOn, n),
    });
    const plan = planReviews({ track: item.track as Track, kind: item.kind, result, confidence, estMinutes: item.estMinutes });
    if (plan) {
      reviews.push({
        id: newId(),
        workspaceId,
        itemId: item.id!,
        mode: plan.mode,
        estMinutes: plan.estMinutes,
        gaps: plan.gaps,
        step: 0,
        dueOn: toDbDate(addDays(doneOn, plan.gaps[0])),
        createdAt: at(doneOn, n),
      });
    }
  });

  return { items, attempts, reviews, setting: { workspaceId, startDate: toDbDate(startDate), lowEnergyDates: [] } };
}

/** Writes the starter into an empty workspace. Every row carries the workspaceId explicitly. */
export async function insertStarter(tx: Pick<Prisma.TransactionClient, "item" | "attempt" | "review" | "setting">, starter: Starter) {
  // One statement for all items: Postgres checks the afterId self-references at the end of the statement
  await tx.item.createMany({ data: starter.items });
  await tx.review.createMany({ data: starter.reviews });
  await tx.attempt.createMany({ data: starter.attempts });
  await tx.setting.create({ data: starter.setting });
}
