import { fromDbDate, type ISODate } from "./dates";
import { isRealNote } from "./mock";
import { APPLICATION_KIND } from "./pipeline";
import type { Db } from "./workspace";
import { planEnd, planFromSetting } from "./plan";
import { planRoadmap } from "./roadmap";
import type { CardItem } from "./today";
import type { ItemStatus, Result, Track } from "./types";

export interface LibraryItem extends CardItem {
  priority: "CORE" | "STRETCH";
  status: ItemStatus;
  completedOn: ISODate | null;
  /** The day the roadmap serves it (planner played forward from the start date); null = after the program */
  plannedOn: ISODate | null;
  /** Not done, and the roadmap had it before today */
  backlog: boolean;
  /** A follow-up whose parent isn't done yet: can't be cleared */
  waitingFor: string | null;
  lastResult: Result | null;
}

export interface Library {
  today: ISODate;
  startDate: ISODate;
  endDate: ISODate;
  /** Tracks in the user's plan (the Library shows these) */
  tracks: Track[];
  /** Roadmap order: by planned day, then backlog order; unplanned and skipped last */
  items: LibraryItem[];
}

/** Every quest in every track, in the order the roadmap serves them (lib/roadmap.ts). */
export async function getLibrary(db: Db, today: ISODate): Promise<Library> {
  const [rows, setting] = await Promise.all([
    db.item.findMany({
      where: { kind: { not: APPLICATION_KIND } },
      include: {
        attempts: { where: { source: "PLAN" }, orderBy: { createdAt: "desc" }, take: 5, select: { note: true, result: true, reviewId: true } },
        after: { select: { title: true, status: true } },
      },
    }),
    db.setting.findFirst(),
  ]);
  const plan = planFromSetting(setting);
  const startDate = plan.startDate;
  const { plannedOn } = planRoadmap({
    startDate,
    plan,
    items: rows.map((i) => ({
      id: i.id,
      track: i.track,
      kind: i.kind,
      mode: i.mode,
      estMinutes: i.estMinutes,
      order: i.order,
      status: i.status,
      completedOn: fromDbDate(i.completedOn),
      availableOn: fromDbDate(i.availableOn),
      afterId: i.afterId,
      pattern: i.pattern,
      diagnostic: i.diagnostic,
      priority: i.priority,
    })),
  });

  const items: LibraryItem[] = rows.map((i) => {
    const planned = plannedOn.get(i.id) ?? null;
    return {
      id: i.id,
      track: i.track,
      kind: i.kind,
      title: i.title,
      url: i.url,
      pattern: i.pattern,
      difficulty: i.difficulty,
      mode: i.mode,
      estMinutes: i.estMinutes,
      hint: i.hint,
      diagnostic: i.diagnostic,
      lastNote: i.attempts.find((a) => isRealNote(a.note))?.note ?? null,
      priority: i.priority,
      status: i.status,
      completedOn: fromDbDate(i.completedOn),
      plannedOn: planned,
      backlog: i.status === "TODO" && !!planned && planned < today,
      waitingFor: i.after && i.after.status !== "DONE" ? i.after.title : null,
      lastResult: i.attempts.find((a) => !a.reviewId)?.result ?? null,
    };
  });

  const orderOf = new Map(rows.map((r) => [r.id, r.order]));
  const rank = (i: LibraryItem) => (i.status === "SKIPPED" ? 2 : i.plannedOn ? 0 : 1);
  items.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.plannedOn ?? "").localeCompare(b.plannedOn ?? "") ||
      orderOf.get(a.id)! - orderOf.get(b.id)!
  );
  return { today, startDate, endDate: planEnd(plan), tracks: plan.tracks, items };
}
