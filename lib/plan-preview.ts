import type { ISODate } from "./dates";
import { planEnd, planMinutes, type PlanConfig } from "./plan";
import type { QueueItem } from "./queue";
import { planRoadmap } from "./roadmap";

/**
 * Onboarding's "will it fit?" preview. Pure: plays the planner forward over the work still open in the
 * plan's tracks (lib/roadmap.ts) and reports whether every core item gets a day before the plan ends.
 */
export interface PlanPreview {
  /** Open core items in the plan's tracks */
  coreItems: number;
  coreMinutes: number;
  /** Core items the plan reaches before its last day */
  corePlanned: number;
  /** Day the last core item is served (null if none are) */
  lastCoreDay: ISODate | null;
  endDate: ISODate;
  /** Minutes the plan offers from its first played day to its end */
  minutesAvailable: number;
}

export function previewPlan(items: QueueItem[], plan: PlanConfig, today: ISODate): PlanPreview {
  // Play from today if the plan started already: what's done stays done, so only open work is planned
  const from = plan.startDate > today ? plan.startDate : today;
  const open = items.filter((i) => i.status === "TODO" && plan.tracks.includes(i.track));
  const openIds = new Set(open.map((i) => i.id));
  // Follow-ups of done items can start right away; links to items outside the plan are dropped
  const playable = open.map((i) => ({ ...i, afterId: i.afterId && openIds.has(i.afterId) ? i.afterId : null }));
  const core = playable.filter((i) => i.priority !== "STRETCH");
  const endDate = planEnd(plan);
  const { plannedOn } = from > endDate ? { plannedOn: new Map<string, ISODate>() } : planRoadmap({ items: playable, startDate: plan.startDate, plan, from });
  const coreDays = core.map((i) => plannedOn.get(i.id)).filter((d): d is ISODate => !!d).sort();
  const remainingDays = Math.max(0, Math.round((Date.parse(endDate) - Date.parse(from)) / 86_400_000) + 1);
  return {
    coreItems: core.length,
    coreMinutes: core.reduce((n, i) => n + i.estMinutes, 0),
    corePlanned: coreDays.length,
    lastCoreDay: coreDays.at(-1) ?? null,
    endDate,
    minutesAvailable: planMinutes({ ...plan, startDate: from, days: remainingDays }),
  };
}

/** Shorthand used by the form: does all core work fit before the end? */
export const fits = (p: PlanPreview) => p.coreItems > 0 && p.corePlanned === p.coreItems;
