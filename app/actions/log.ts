"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action";
import { addDays, fromDbDate, toDbDate, todayIST } from "@/lib/dates";
import { replayDate } from "@/lib/outbox";
import { assertDemoCapacity } from "@/lib/demo/session";
import { actionScope, failure, writeTx } from "@/lib/identity";
import { isReviewSuccess, nextReview, planReviews } from "@/lib/review";

const logSchema = z
  .object({
    itemId: z.string().optional(),
    reviewId: z.string().optional(),
    result: z.enum(["CLEAN", "HINTED", "FAILED"]),
    minutes: z.number().int().min(1).max(600),
    confidence: z.number().int().min(1).max(5),
    note: z.string().max(4000).optional(),
    /** IST date the card was cleared on the device; only differs from today for offline replays */
    doneOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    /** Finished in the Study section: its note and flashcards stay there. Reviews keep their own source. */
    source: z.enum(["PLAN", "STUDY"]).default("PLAN"),
  })
  .refine((v) => !!v.itemId !== !!v.reviewId, { message: "Provide exactly one of itemId or reviewId" });

export type LogInput = z.input<typeof logSchema>;

/** Logs an attempt on an item or a review and schedules the next spaced review. */
export async function logAttempt(input: LogInput): Promise<ActionResult<{ nextDueOn: string | null }>> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  const parsed = logSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { itemId, reviewId, result, minutes, confidence, source } = parsed.data;
  const note = parsed.data.note?.trim() || null;
  const today = replayDate(parsed.data.doneOn, todayIST());
  const doneOn = toDbDate(today);

  try {
    const nextDueOn = await writeTx(scope, async (tx) => {
      if (scope.kind === "demo") await assertDemoCapacity(tx, scope.workspaceId, "attempt");
      if (reviewId) {
        const review = await tx.review.findUnique({ where: { id: reviewId } });
        if (!review) throw new Error("Review not found");
        // Claim it atomically: two replays at once (two tabs, two devices) can't both pass a read-then-write check
        const claimed = await tx.review.updateMany({ where: { id: reviewId, status: "PENDING" }, data: { status: "DONE", completedOn: doneOn } });
        if (claimed.count === 0) throw new Error("Review already logged");

        // A review belongs where it was scheduled (Today or Study), whichever page it's answered from
        await tx.attempt.create({ data: { itemId: review.itemId, reviewId, doneOn, result, minutes, confidence, note, source: review.source } });

        const next = nextReview(review.gaps, review.step, isReviewSuccess(result, confidence), today);
        if (!next) return null;
        await tx.review.create({
          data: {
            itemId: review.itemId,
            mode: review.mode,
            estMinutes: review.estMinutes,
            gaps: review.gaps,
            step: next.step,
            dueOn: toDbDate(next.dueOn),
            source: review.source,
          },
        });
        return next.dueOn;
      }

      const item = await tx.item.findUnique({ where: { id: itemId! } });
      if (!item) throw new Error("Item not found");
      const claimed = await tx.item.updateMany({ where: { id: item.id, status: { not: "DONE" } }, data: { status: "DONE", completedOn: doneOn } });
      if (claimed.count === 0) throw new Error("Already logged");

      await tx.attempt.create({ data: { itemId: item.id, doneOn, result, minutes, confidence, note, source } });

      const plan = planReviews({ track: item.track, kind: item.kind, result, confidence, estMinutes: item.estMinutes });
      if (!plan) return null;
      const dueOn = addDays(today, plan.gaps[0]);
      // Study's flashcards stay in Study, Today's on Today and Cards
      await tx.review.create({
        data: { itemId: item.id, mode: plan.mode, estMinutes: plan.estMinutes, gaps: plan.gaps, step: 0, dueOn: toDbDate(dueOn), source },
      });
      return dueOn;
    });

    revalidatePath("/", "layout");
    return { success: true, data: { nextDueOn: nextDueOn } };
  } catch (e) {
    return failure(e, "Could not save");
  }
}

/** Reverts a mis-tapped completion from today: removes today's attempt and the review it scheduled. */
export async function undoItem(itemId: string): Promise<ActionResult> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  const today = toDbDate(todayIST());
  try {
    await writeTx(scope, async (tx) => {
      const item = await tx.item.findUnique({ where: { id: itemId } });
      if (!item || item.status !== "DONE" || fromDbDate(item.completedOn) !== todayIST()) {
        throw new Error("Only items finished today can be undone");
      }
      await tx.attempt.deleteMany({ where: { itemId, reviewId: null, doneOn: today } });
      // Finished today, so any pending review was scheduled by today's completion
      await tx.review.deleteMany({ where: { itemId, status: "PENDING" } });
      await tx.item.update({ where: { id: itemId }, data: { status: "TODO", completedOn: null } });
    });
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    return failure(e, "Could not undo");
  }
}

/**
 * Reverts a review logged today (a mis-swipe on a flashcard, a mis-logged rematch): removes the
 * attempt, the follow-up review it scheduled, and makes the review due again.
 */
export async function undoReview(reviewId: string): Promise<ActionResult> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  const today = toDbDate(todayIST());
  try {
    await writeTx(scope, async (tx) => {
      const review = await tx.review.findUnique({ where: { id: reviewId } });
      if (!review || review.status !== "DONE" || fromDbDate(review.completedOn) !== todayIST()) {
        throw new Error("Only reviews finished today can be undone");
      }
      const attempt = await tx.attempt.findFirst({ where: { reviewId, doneOn: today }, orderBy: { createdAt: "desc" } });
      if (attempt) {
        // The next review in the plan was created in the same transaction as this attempt
        await tx.review.deleteMany({ where: { itemId: review.itemId, status: "PENDING", createdAt: { gte: attempt.createdAt } } });
        await tx.attempt.delete({ where: { id: attempt.id } });
      }
      await tx.review.update({ where: { id: reviewId }, data: { status: "PENDING", completedOn: null } });
    });
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    return failure(e, "Could not undo");
  }
}
