import { addDays, type ISODate } from "./dates";
import { ORIGINAL_PLAN, planEnd, type PlanConfig } from "./plan";
import { buildToday, type QueueItem, type QueueReview } from "./queue";
import { isReviewSuccess, nextReview, planReviews } from "./review";
import type { Result } from "./types";

export interface RoadmapDay {
  date: ISODate;
  /** Minutes of items and reviews planned */
  minutes: number;
  /** Including fixed blocks (contest, retro, mock) that have no entries */
  planned: number;
}

type PlannedReview = QueueReview & { gaps: number[]; step: number };

/**
 * The roadmap as the planner would serve it: plays buildToday forward day by day from `from`
 * (default: the start date) to the program's last day, finishing everything each day's list holds,
 * and records the day each item is served. Pure.
 *
 * Used for the Library (the order you'll meet each quest, and "Backlog" for what the roadmap expected
 * done before today) and by the program simulation tests. Every item starts as not done, so the plan
 * is the same however far along you are; skipped items stay skipped.
 */
export function planRoadmap({
  items,
  startDate,
  plan,
  from = startDate,
  until = planEnd({ startDate, days: plan?.days ?? ORIGINAL_PLAN.days }),
  resultFor = () => "CLEAN",
}: {
  items: QueueItem[];
  startDate: ISODate;
  /** The user's program (lib/plan.ts); unset parts are the original plan */
  plan?: Partial<Omit<PlanConfig, "startDate">>;
  /** First day to play; a later date replays the rest of the program as if nothing were done yet */
  from?: ISODate;
  /** Last day to play (inclusive) */
  until?: ISODate;
  /** Result of the n-th attempt in the plan (reviews depend on it) */
  resultFor?: (n: number) => Result;
}): { plannedOn: Map<string, ISODate>; days: RoadmapDay[]; items: QueueItem[] } {
  const work = items.map((i) => ({ ...i, status: i.status === "SKIPPED" ? ("SKIPPED" as const) : ("TODO" as const), completedOn: null }));
  const byId = new Map(work.map((i) => [i.id, i]));
  const reviews: PlannedReview[] = [];
  const plannedOn = new Map<string, ISODate>();
  const out: RoadmapDay[] = [];
  let n = 0;

  for (let date = from; date <= until; date = addDays(date, 1)) {
    const today = buildToday({ date, startDate, items: work, reviews, plan });
    const minutes = today.sections.flatMap((s) => s.entries).reduce((m, e) => m + e.estMinutes, 0);
    // Free time is an offer, not planned work
    const blocks = today.sections.filter((s) => s.block && !s.entries.length && s.key !== "free").reduce((m, s) => m + s.budget, 0);
    out.push({ date, minutes, planned: minutes + blocks });

    for (const entry of today.sections.flatMap((s) => s.entries)) {
      const result = resultFor(++n);
      if (entry.type === "item") {
        const item = byId.get(entry.id)!;
        Object.assign(item, { status: "DONE", completedOn: date });
        plannedOn.set(item.id, date);
        const p = planReviews({ track: item.track, kind: item.kind, result, confidence: 3, estMinutes: item.estMinutes });
        if (p) {
          reviews.push({ id: `rv${n}`, itemId: item.id, track: item.track, mode: p.mode, estMinutes: p.estMinutes, dueOn: addDays(date, p.gaps[0]), status: "PENDING", completedOn: null, gaps: p.gaps, step: 0 });
        }
      } else {
        const r = reviews.find((x) => x.id === entry.id)!;
        Object.assign(r, { status: "DONE", completedOn: date });
        const next = nextReview(r.gaps, r.step, isReviewSuccess(result, 3), date);
        if (next) reviews.push({ ...r, id: `rv${++n}`, status: "PENDING", completedOn: null, dueOn: next.dueOn, step: next.step });
      }
    }
  }
  return { plannedOn, days: out, items: work };
}
