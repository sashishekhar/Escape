"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action";
import { addDays, toDbDate, todayIST } from "@/lib/dates";
import { DAY_MODES, withDayMode, type DayMode } from "@/lib/day-mode";
import { APPLICATION_KIND } from "@/lib/pipeline";
import { prisma } from "@/lib/prisma";
import { hasSession } from "@/lib/session";

const TRACKS = ["DSA", "HLD", "LLD", "WEBDEV", "AI", "CAREER"] as const;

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

/**
 * A follow-up (recall / implement) only unlocks once its parent is DONE, so skipping a parent would
 * leave it locked forever and still counted as remaining work. Its open follow-ups go with it.
 */
async function withFollowups(ids: string[], status: "TODO" | "SKIPPED"): Promise<string[]> {
  // Transitive: walkthrough parts chain part 1 → 2 → 3 → 4 → rehearsal, so follow the whole chain
  const all = new Set(ids);
  let frontier = ids;
  while (frontier.length) {
    const followups = await prisma.item.findMany({
      where: { afterId: { in: frontier }, status: status === "SKIPPED" ? "TODO" : "SKIPPED" },
      select: { id: true },
    });
    frontier = followups.map((f) => f.id).filter((id) => !all.has(id));
    frontier.forEach((id) => all.add(id));
  }
  return [...all];
}

/** Skips (scope cut) or restores a single item, together with its follow-ups. */
export async function setSkipped(itemId: string, skipped: boolean): Promise<ActionResult> {
  return run(async () => {
    const item = await prisma.item.findUniqueOrThrow({ where: { id: itemId } });
    if (item.status === "DONE") throw new Error("Finished items can't be skipped");
    if (!skipped && item.afterId) {
      const parent = await prisma.item.findUnique({ where: { id: item.afterId }, select: { status: true, title: true } });
      if (parent?.status === "SKIPPED") throw new Error(`Restore "${parent.title}" first: this one unlocks after it`);
    }
    const status = skipped ? "SKIPPED" : "TODO";
    await prisma.item.updateMany({ where: { id: { in: await withFollowups([itemId], status) } }, data: { status } });
  }, "Could not update item");
}

export async function setPriority(itemId: string, priority: "CORE" | "STRETCH"): Promise<ActionResult> {
  return run(async () => {
    await prisma.item.update({ where: { id: itemId }, data: { priority } });
  }, "Could not update priority");
}

/** Skips the last `count` open STRETCH items of a track (the one-click cut on Progress). */
export async function cutStretch(track: (typeof TRACKS)[number], count: number): Promise<ActionResult> {
  return run(async () => {
    const items = await prisma.item.findMany({
      where: { track, priority: "STRETCH", status: "TODO" },
      orderBy: { order: "desc" },
      take: count,
      select: { id: true },
    });
    const ids = await withFollowups(items.map((i) => i.id), "SKIPPED");
    await prisma.item.updateMany({ where: { id: { in: ids } }, data: { status: "SKIPPED" } });
  }, "Could not cut items");
}

/**
 * Moves an item one step up/down among the open items of its track, or straight to the front.
 * Follow-ups (recall/implement) move with nothing else; they still wait for their parent.
 */
export async function moveItem(itemId: string, direction: "up" | "down" | "top"): Promise<ActionResult> {
  return run(async () => {
    const item = await prisma.item.findUniqueOrThrow({ where: { id: itemId } });
    const open = await prisma.item.findMany({
      where: { track: item.track, status: "TODO", kind: { not: APPLICATION_KIND } },
      orderBy: { order: "asc" },
      select: { id: true, order: true },
    });
    const idx = open.findIndex((i) => i.id === itemId);
    if (idx < 0) throw new Error("Only open items can be reordered");

    if (direction === "top") {
      // Below every item in the track, done ones included. Seed orders start at 0, so a pinned
      // item's order is negative, which Today reads as "you chose this next" (lib/strength.ts rankDsa).
      const min = await prisma.item.aggregate({ where: { track: item.track }, _min: { order: true } });
      await prisma.item.update({ where: { id: itemId }, data: { order: Math.min(0, min._min.order ?? 0) - 10 } });
      return;
    }
    const other = open[direction === "up" ? idx - 1 : idx + 1];
    if (!other) return;
    await prisma.$transaction([
      prisma.item.update({ where: { id: itemId }, data: { order: other.order } }),
      prisma.item.update({ where: { id: other.id }, data: { order: item.order } }),
    ]);
  }, "Could not move item");
}

const addSchema = z.object({
  track: z.enum(TRACKS),
  title: z.string().trim().min(2).max(200),
  url: z.union([z.url(), z.literal("")]).optional(),
  pattern: z.string().trim().max(60).optional(),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),
  mode: z.enum(["COMMUTE", "DESK"]),
  estMinutes: z.number().int().min(3).max(300),
  priority: z.enum(["CORE", "STRETCH"]),
  next: z.boolean(),
});

export type AddItemInput = z.infer<typeof addSchema>;

/** Adds a custom item at the end of its backlog, or at the front when `next` is set. */
export async function addItem(input: AddItemInput): Promise<ActionResult> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { next, url, pattern, difficulty, ...data } = parsed.data;
  return run(async () => {
    const edge = await prisma.item.aggregate({ where: { track: data.track }, _min: { order: true }, _max: { order: true } });
    // "Next" pins it like Move to top: negative order (see moveItem)
    const order = next ? Math.min(0, edge._min.order ?? 0) - 10 : (edge._max.order ?? 0) + 10;
    await prisma.item.create({
      data: {
        ...data,
        key: `custom:${crypto.randomUUID()}`,
        kind: data.track === "DSA" ? "PROBLEM" : data.track === "CAREER" ? "TASK" : data.mode === "COMMUTE" ? "CONCEPT" : "HANDS_ON",
        url: url || null,
        pattern: pattern || null,
        difficulty: data.track === "DSA" ? (difficulty ?? "MEDIUM") : null,
        order,
      },
    });
  }, "Could not add item");
}

/** Starts another program cycle tomorrow (Stats, once the program is over). Backlogs and history carry on. */
export async function startNewCycle(): Promise<ActionResult> {
  return run(async () => {
    await prisma.setting.update({ where: { id: 1 }, data: { startDate: toDbDate(addDays(todayIST(), 1)) } });
  }, "Could not start a new cycle");
}

/** Sets today's mode (Normal / Easy / Off / Interview), stored in Setting.lowEnergyDates (lib/day-mode.ts). */
export async function setDayMode(mode: DayMode): Promise<ActionResult> {
  if (!DAY_MODES.includes(mode)) return { success: false, error: "Unknown day mode" };
  return run(async () => {
    const setting = await prisma.setting.findUniqueOrThrow({ where: { id: 1 } });
    await prisma.setting.update({ where: { id: 1 }, data: { lowEnergyDates: withDayMode(setting.lowEnergyDates, todayIST(), mode) } });
  }, "Could not update");
}
