import { fromDbDate, type ISODate } from "./dates";
import { APPLICATION_KIND } from "./pipeline";
import { programWeeks, type PlanConfig } from "./plan";
import type { QueueItem } from "./queue";
import { GENERIC_CAREER_PREFIX, careerTasks } from "./starter";
import type { Track } from "./types";
import type { Db } from "./workspace";

/**
 * Database side of a plan change (onboarding, Account → Change study plan). Everything goes through the
 * caller's workspace-scoped client.
 */

/** The workspace's study items as planner input (applications aren't study items). */
export async function getPlanItems(db: Db): Promise<QueueItem[]> {
  const rows = await db.item.findMany({
    where: { kind: { not: APPLICATION_KIND } },
    select: { id: true, track: true, kind: true, mode: true, estMinutes: true, order: true, status: true, completedOn: true, availableOn: true, afterId: true, pattern: true, diagnostic: true, priority: true },
  });
  return rows.map((i) => ({ ...i, completedOn: fromDbDate(i.completedOn), availableOn: fromDbDate(i.availableOn) }));
}

export interface TrackSummary {
  track: Track;
  /** Open core items and their minutes */
  openCore: number;
  openMinutes: number;
  done: number;
}

/** Per track: how much core work is still open (onboarding shows it next to each track). */
export function summarizeTracks(items: QueueItem[], tracks: Track[]): TrackSummary[] {
  return tracks.map((track) => {
    const own = items.filter((i) => i.track === track);
    const open = own.filter((i) => i.status === "TODO" && i.priority !== "STRETCH");
    return { track, openCore: open.length, openMinutes: open.reduce((n, i) => n + i.estMinutes, 0), done: own.filter((i) => i.status === "DONE").length };
  });
}

/**
 * Re-dates the generic career tasks for a plan: adds the ones a longer plan needs, moves open ones to
 * their week, and drops open ones past the new end. Finished or logged tasks stay as they are.
 * Workspaces without generic tasks (the original owner's, with its own career plan) are left alone.
 */
export async function syncCareerTasks(db: Db, plan: Pick<PlanConfig, "startDate" | "days">): Promise<void> {
  const existing = await db.item.findMany({
    where: { key: { startsWith: GENERIC_CAREER_PREFIX } },
    select: { id: true, key: true, status: true, _count: { select: { attempts: true } } },
  });
  if (!existing.length) return;
  const wanted = careerTasks(plan.startDate, programWeeks(plan));
  const byKey = new Map(existing.map((e) => [e.key, e]));
  const open = (e: (typeof existing)[number]) => e.status === "TODO" && e._count.attempts === 0;

  const last = await db.item.aggregate({ where: { track: "CAREER", kind: { not: APPLICATION_KIND } }, _max: { order: true } });
  let order = (last._max.order ?? 0) + 10;
  for (const t of wanted) {
    const e = byKey.get(t.key);
    if (!e) {
      await db.item.create({ data: { ...t, order } });
      order += 10;
    } else if (open(e)) {
      await db.item.update({ where: { id: e.id }, data: { availableOn: t.availableOn } });
    }
  }
  const wantedKeys = new Set(wanted.map((t) => t.key));
  const stale = existing.filter((e) => !wantedKeys.has(e.key) && open(e)).map((e) => e.id);
  if (stale.length) await db.item.deleteMany({ where: { id: { in: stale } } });
}

/**
 * Leaving the auto-planned program: its pending flashcards and rematches move to the Study section,
 * so nothing is left waiting on pages a self-study account doesn't see.
 */
export async function moveReviewsToStudy(db: Db): Promise<number> {
  const { count } = await db.review.updateMany({ where: { status: "PENDING", source: "PLAN" }, data: { source: "STUDY" } });
  return count;
}

export const isValidStart = (date: ISODate, today: ISODate) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Math.abs(Date.parse(date) - Date.parse(today)) <= 366 * 86_400_000;
