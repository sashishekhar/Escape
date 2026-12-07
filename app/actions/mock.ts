"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action";
import { getMockPool } from "@/lib/data";
import { addDays, toDbDate, todayIST } from "@/lib/dates";
import { mockNote, pickMock, type MockCandidate } from "@/lib/mock";
import { assertDemoCapacity } from "@/lib/demo/session";
import { actionScope, failure, writeTx } from "@/lib/identity";
import { planReviews } from "@/lib/review";

/** Picks the problems for a mock. Titles come back too, but the page keeps them hidden until you finish. */
export async function startMock(kind: "single" | "set"): Promise<ActionResult<MockCandidate[]>> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  if (kind !== "single" && kind !== "set") return { success: false, error: "Unknown mock" };
  const picks = pickMock(await getMockPool(scope.db), kind, todayIST());
  if (!picks.length) return { success: false, error: "Solve a few mediums first: mocks reuse problems you've already cleared." };
  return { success: true, data: picks };
}

const logSchema = z.object({
  itemId: z.string().min(1),
  result: z.enum(["CLEAN", "HINTED", "FAILED"]),
  minutes: z.number().int().min(1).max(300),
  confidence: z.number().int().min(1).max(5),
  note: z.string().max(4000).optional(),
});

/**
 * Logs a mock as an ordinary attempt tagged [Mock] (no schema change). A miss schedules a timed
 * rematch, unless one is already pending for that problem.
 */
export async function logMock(input: z.input<typeof logSchema>): Promise<ActionResult> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  const parsed = logSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { itemId, result, minutes, confidence, note } = parsed.data;
  const today = todayIST();
  try {
    await writeTx(scope, async (tx) => {
      if (scope.kind === "demo") await assertDemoCapacity(tx, scope.workspaceId, "attempt");
      const item = await tx.item.findUnique({ where: { id: itemId } });
      if (!item || item.track !== "DSA") throw new Error("Problem not found");
      await tx.attempt.create({ data: { itemId, doneOn: toDbDate(today), result, minutes, confidence, note: mockNote(note) } });
      const plan = planReviews({ track: "DSA", kind: item.kind, result, confidence, estMinutes: item.estMinutes });
      if (!plan || plan.mode !== "DESK") return;
      const pending = await tx.review.count({ where: { itemId, status: "PENDING", mode: "DESK" } });
      if (pending) return;
      await tx.review.create({
        data: { itemId, mode: plan.mode, estMinutes: plan.estMinutes, gaps: plan.gaps, step: 0, dueOn: toDbDate(addDays(today, plan.gaps[0])) },
      });
    });
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    return failure(e, "Could not save");
  }
}
