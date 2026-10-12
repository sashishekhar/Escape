"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action";
import { toDbDate } from "@/lib/dates";
import { APPLICATION_KIND, STAGES, applicationTitle } from "@/lib/pipeline";
import { prisma } from "@/lib/prisma";
import { hasSession } from "@/lib/session";

// Applications are stored as CAREER items (see lib/pipeline.ts), so no schema change was needed.

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

async function run(fn: () => Promise<void>, fallback: string): Promise<ActionResult> {
  if (!(await hasSession())) return { success: false, error: "Session expired. Log in again.", code: "AUTH" };
  try {
    await fn();
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : fallback };
  }
}

const addSchema = z.object({
  company: z.string().trim().min(1, "Company is required").max(100),
  role: z.string().trim().max(100).default(""),
  url: z.union([z.url(), z.literal("")]).optional(),
  stage: z.enum(STAGES).default("APPLIED"),
  nextStepOn: z.union([date, z.literal("")]).optional(),
});

export type AddApplicationInput = z.input<typeof addSchema>;

export async function addApplication(input: AddApplicationInput): Promise<ActionResult> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { company, role, url, stage, nextStepOn } = parsed.data;
  return run(async () => {
    await prisma.item.create({
      data: {
        key: `app:${crypto.randomUUID()}`,
        track: "CAREER",
        kind: APPLICATION_KIND,
        title: applicationTitle(company, role),
        url: url || null,
        pattern: stage,
        mode: "DESK",
        estMinutes: 30,
        order: 0,
        availableOn: nextStepOn ? toDbDate(nextStepOn) : null,
      },
    });
  }, "Could not add application");
}

const updateSchema = z.object({
  id: z.string().min(1),
  stage: z.enum(STAGES).optional(),
  /** "" clears the date */
  nextStepOn: z.union([date, z.literal("")]).optional(),
  notes: z.string().max(2000).optional(),
});

export async function updateApplication(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { id, stage, nextStepOn, notes } = parsed.data;
  return run(async () => {
    const { count } = await prisma.item.updateMany({
      where: { id, kind: APPLICATION_KIND },
      data: {
        ...(stage !== undefined && { pattern: stage }),
        ...(nextStepOn !== undefined && { availableOn: nextStepOn ? toDbDate(nextStepOn) : null }),
        ...(notes !== undefined && { hint: notes.trim() || null }),
      },
    });
    if (!count) throw new Error("Application not found");
  }, "Could not update application");
}

/** For typos and duplicates. A rejection is a stage, not a delete, so the history stays. */
export async function deleteApplication(id: string): Promise<ActionResult> {
  return run(async () => {
    const { count } = await prisma.item.deleteMany({ where: { id, kind: APPLICATION_KIND } });
    if (!count) throw new Error("Application not found");
  }, "Could not delete application");
}
