"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action";
import { todayIST, toDbDate } from "@/lib/dates";
import { actionScope, failure, writeTx } from "@/lib/identity";
import { ALL_TRACKS, PLAN_LIMITS, type PlanConfig } from "@/lib/plan";
import { previewPlan as preview, type PlanPreview } from "@/lib/plan-preview";
import { getPlanItems, isValidStart, moveReviewsToStudy, syncCareerTasks } from "@/lib/plan-sync";

/** How the user studies (onboarding, Account → Change study plan). */

const planSchema = z.object({
  tracks: z.array(z.enum(ALL_TRACKS as [string, ...string[]])).min(1, "Pick at least one track.").max(ALL_TRACKS.length),
  days: z.number().int().min(PLAN_LIMITS.days.min).max(PLAN_LIMITS.days.max),
  startDate: z.string(),
  weekdayMinutes: z.number().int().min(PLAN_LIMITS.weekdayMinutes.min).max(PLAN_LIMITS.weekdayMinutes.max),
  sundayMinutes: z.number().int().min(PLAN_LIMITS.sundayMinutes.min).max(PLAN_LIMITS.sundayMinutes.max),
});

export type PlanInput = z.input<typeof planSchema>;

function parsePlan(input: PlanInput): PlanConfig | string {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return parsed.error.issues[0].message;
  if (!isValidStart(parsed.data.startDate, todayIST())) return "Pick a start date within a year of today.";
  // Keep the canonical track order
  return { ...parsed.data, tracks: ALL_TRACKS.filter((t) => parsed.data.tracks.includes(t)) };
}

/** Will the core work fit? Plays the planner forward over this account's open items (nothing is saved). */
export async function previewPlan(input: PlanInput): Promise<ActionResult<PlanPreview>> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  const plan = parsePlan(input);
  if (typeof plan === "string") return { success: false, error: plan };
  try {
    return { success: true, data: preview(await getPlanItems(scope.db), plan, todayIST()) };
  } catch (e) {
    return failure(e, "Could not preview the plan");
  }
}

/** Auto-planned program with these settings. Progress is kept; only what's planned next changes. */
export async function chooseScheduler(input: PlanInput): Promise<ActionResult> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  const plan = parsePlan(input);
  if (typeof plan === "string") return { success: false, error: plan };
  try {
    await writeTx(scope, async (db) => {
      const { count } = await db.setting.updateMany({
        data: {
          studyMode: "SCHEDULER",
          startDate: toDbDate(plan.startDate),
          programDays: plan.days,
          tracks: plan.tracks as PlanConfig["tracks"],
          weekdayMinutes: plan.weekdayMinutes,
          sundayMinutes: plan.sundayMinutes,
        },
      });
      if (!count) throw new Error("Settings not found");
      await syncCareerTasks(db, plan);
    });
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    return failure(e, "Could not save the plan");
  }
}

/** Self-study only: the Study section, no daily plan. The plan's settings are kept for a later switch back. */
export async function chooseSelfStudy(): Promise<ActionResult> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  try {
    await writeTx(scope, async (db) => {
      const { count } = await db.setting.updateMany({ data: { studyMode: "SELF_STUDY", emailBrief: false } });
      if (!count) throw new Error("Settings not found");
      await moveReviewsToStudy(db);
    });
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    return failure(e, "Could not save");
  }
}
