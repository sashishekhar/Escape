import { execSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "../generated/prisma/client";
import { createAccount } from "./accounts";
import { getNotes, getProgress, getReviewDeck, getStudy } from "./data";
import { toDbDate } from "./dates";
import { getTodayView } from "./today";
import { scopedClient } from "./workspace";

/**
 * The Study section's separation on a real database (PGlite): completion is shared with the plan, but
 * Study's notes, time and flashcards never show on Today, Cards, the Journal or Stats, and Study work
 * doesn't fill Today's budget.
 */

let pg: PGlite;
let db: PrismaClient;
beforeAll(async () => {
  const sql = execSync("npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  pg = new PGlite();
  await pg.exec(sql);
  db = new PrismaClient({ adapter: new PrismaPGlite(pg) });
}, 120_000);
afterAll(async () => {
  await db.$disconnect();
  await pg.close();
});

const TODAY = "2026-12-11";

describe("Study vs the plan, on a real database", { timeout: 60_000 }, () => {
  it("shares completion, keeps Study's history to itself, and stays extra on Today", async () => {
    const { account } = await createAccount(db, { email: "s@example.com", password: "a long enough passphrase", ip: "192.0.2.1", secret: "s", today: "2026-12-10" });
    const ws = scopedClient(db, account.workspaceId);
    await ws.setting.updateMany({ data: { studyMode: "SCHEDULER", tracks: ["AI"], weekdayMinutes: 120, programDays: 30 } });

    const before = await getTodayView(ws, TODAY);
    const plannedIds = before.sections.flatMap((s) => s.cards.map((c) => c.item.id));
    expect(plannedIds.length).toBeGreaterThan(0);

    // Finish today's first planned AI item, plus another, in Study (as app/actions/log.ts does with source STUDY)
    const studied = await ws.item.findMany({ where: { id: { in: plannedIds.slice(0, 2) } } });
    for (const item of studied) {
      await ws.item.update({ where: { id: item.id }, data: { status: "DONE", completedOn: toDbDate(TODAY) } });
      await ws.attempt.create({ data: { itemId: item.id, doneOn: toDbDate(TODAY), result: "CLEAN", minutes: 30, confidence: 4, note: "Study-only insight", source: "STUDY" } });
      await ws.review.create({ data: { itemId: item.id, mode: "COMMUTE", estMinutes: 5, gaps: [7, 21, 45], step: 0, dueOn: toDbDate(TODAY), source: "STUDY" } });
    }

    // Today: the studied items aren't there, and the plan is still full
    const after = await getTodayView(ws, TODAY);
    const afterIds = after.sections.flatMap((s) => s.cards.map((c) => c.item.id));
    for (const item of studied) expect(afterIds).not.toContain(item.id);
    expect(afterIds.length).toBeGreaterThanOrEqual(plannedIds.length - 1);
    expect(after.sections.some((s) => s.key === "flashcards")).toBe(false);

    // Journal, Cards and Stats: nothing from Study
    expect((await getNotes(ws)).map((n) => n.note)).not.toContain("Study-only insight");
    expect((await getReviewDeck(ws, TODAY)).flashcards).toEqual([]);
    const progress = await getProgress(ws, TODAY);
    expect(progress.totals.minutes).toBe(0);
    expect(progress.totals.attempts).toBe(0);
    // ...but the work is done: Stats counts it as done core work
    expect(progress.tracks.find((t) => t.track === "AI")!.coreDone).toBe(2);
    expect(progress.tracks.map((t) => t.track)).toEqual(["AI"]);

    // Study: done here, its time, its own cards
    const { track } = await getStudy(ws, "AI", TODAY);
    expect(track.done).toBe(2);
    expect(track.minutesToday).toBe(60);
    expect(track.cardsDue).toBe(2);
    const rows = track.groups.flatMap((g) => g.rows).filter((r) => r.done);
    expect(rows.every((r) => r.doneVia === "STUDY" && r.undoable && r.lastNote === "Study-only insight")).toBe(true);
    expect((await getReviewDeck(ws, TODAY, "STUDY")).flashcards.map((f) => f.note)).toEqual(["Study-only insight", "Study-only insight"]);
  });
});
