"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action";
import { addDays, fromDbDate, toDbDate, todayIST } from "@/lib/dates";
import { replayDate } from "@/lib/outbox";
import { prisma } from "@/lib/prisma";
import { isReviewSuccess, nextReview, planReviews } from "@/lib/review";
import { hasSession } from "@/lib/session";

const logSchema = z
  .object({
    itemId: z.string().optional(),
    reviewId: z.string().optional(),
    result: z.enum(["CLEAN", "HINTED", "FAILED"]),
    minutes: z.number().int().min(1).max(600),
    confidence: z.number().int().min(1).max(5),
    note: z.string().max(4000).optional(),
    /** Set by the client so a replay from the offline outbox can't log twice */
    clientId: z.string().uuid().optional(),
    /** IST date the card was cleared on the device; only differs from today for offline replays */
    doneOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .refine((v) => !!v.itemId !== !!v.reviewId, { message: "Provide exactly one of itemId or reviewId" });

export type LogInput = z.infer<typeof logSchema>;

const SESSION_EXPIRED = { success: false, error: "Session expired. Log in again.", code: "AUTH" } as const;

/** Logs an attempt on an item or a review and schedules the next spaced review. */
export async function logAttempt(input: LogInput): Promise<ActionResult<{ nextDueOn: string | null }>> {
  if (!(await hasSession())) return SESSION_EXPIRED;
  const parsed = logSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { itemId, reviewId, result, minutes, confidence, clientId } = parsed.data;
  const note = parsed.data.note?.trim() || null;
  const today = replayDate(parsed.data.doneOn, todayIST());
  const doneOn = toDbDate(today);

  // Replayed from the outbox after an earlier send already got through
  if (clientId && (await prisma.attempt.findUnique({ where: { clientId }, select: { id: true } }))) {
    return { success: true, data: { nextDueOn: null } };
  }

  try {
    const nextDueOn = await prisma.$transaction(async (tx) => {
      if (reviewId) {
        const review = await tx.review.findUnique({ where: { id: reviewId } });
        if (!review) throw new Error("Review not found");
        if (review.status === "DONE") throw new Error("Review already logged");

        await tx.attempt.create({ data: { itemId: review.itemId, reviewId, doneOn, result, minutes, confidence, note, clientId } });
        await tx.review.update({ where: { id: reviewId }, data: { status: "DONE", completedOn: doneOn } });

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
          },
        });
        return next.dueOn;
      }

      const item = await tx.item.findUnique({ where: { id: itemId! } });
      if (!item) throw new Error("Item not found");
      if (item.status === "DONE") throw new Error("Item already logged today");

      await tx.attempt.create({ data: { itemId: item.id, doneOn, result, minutes, confidence, note, clientId } });
      await tx.item.update({ where: { id: item.id }, data: { status: "DONE", completedOn: doneOn } });

      const plan = planReviews({ track: item.track, kind: item.kind, result, confidence, estMinutes: item.estMinutes });
      if (!plan) return null;
      const dueOn = addDays(today, plan.gaps[0]);
      await tx.review.create({
        data: { itemId: item.id, mode: plan.mode, estMinutes: plan.estMinutes, gaps: plan.gaps, step: 0, dueOn: toDbDate(dueOn) },
      });
      return dueOn;
    });

    revalidatePath("/", "layout");
    return { success: true, data: { nextDueOn: nextDueOn } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Could not save" };
  }
}

/** Reverts a mis-tapped completion from today: removes today's attempt and the review it scheduled. */
export async function undoItem(itemId: string): Promise<ActionResult> {
  if (!(await hasSession())) return SESSION_EXPIRED;
  const today = toDbDate(todayIST());
  try {
    await prisma.$transaction(async (tx) => {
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
    return { success: false, error: e instanceof Error ? e.message : "Could not undo" };
  }
}

/**
 * Reverts a review logged today (a mis-swipe on a flashcard, a mis-logged rematch): removes the
 * attempt, the follow-up review it scheduled, and makes the review due again.
 */
export async function undoReview(reviewId: string): Promise<ActionResult> {
  if (!(await hasSession())) return SESSION_EXPIRED;
  const today = toDbDate(todayIST());
  try {
    await prisma.$transaction(async (tx) => {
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
    return { success: false, error: e instanceof Error ? e.message : "Could not undo" };
  }
}
