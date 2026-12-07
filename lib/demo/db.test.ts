import { execSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "../../generated/prisma/client";

/**
 * Database-backed tests on PGlite (real Postgres, in process, thrown away after the run). Two separate
 * databases, like production: a "live" one with the owner's data and a "demo" one with visitors.
 * Never touches Neon. PGlite has a single connection, so lock *waiting* isn't exercised here; the lock
 * statements still run, and the outcomes they guard (late writes after reset/cleanup) are tested.
 */

process.env.DEMO_MAX_ACTIVE = "6";
const { DEMO } = await import("./config");
const session = await import("./session");
const { hashDemoToken } = await import("./token");
const { OWNER_WORKSPACE_ID, scopedClient } = await import("../workspace");
const { exportBackup } = await import("../backup");

let schemaSql = "";
const dbs: { pg: PGlite; client: PrismaClient }[] = [];

async function freshDb(): Promise<PrismaClient> {
  const pg = new PGlite();
  await pg.exec(schemaSql);
  const client = new PrismaClient({ adapter: new PrismaPGlite(pg) });
  dbs.push({ pg, client });
  return client;
}

const T0 = new Date("2026-12-07T06:00:00Z");
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const IP = { ip: "203.0.113.7", ipSecret: "test-secret" };

beforeAll(() => {
  schemaSql = execSync("npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}, 120_000);

afterAll(async () => {
  for (const { client, pg } of dbs) {
    await client.$disconnect();
    await pg.close();
  }
});

/** The owner's live database: a few rows that must never change. */
async function liveDb() {
  const live = await freshDb();
  await live.workspace.create({ data: { id: OWNER_WORKSPACE_ID } });
  const owner = scopedClient(live, OWNER_WORKSPACE_ID);
  const item = await owner.item.create({ data: { key: "dsa:secret", track: "DSA", kind: "PROBLEM", title: "Owner's private problem", mode: "DESK", estMinutes: 30, order: 1 } });
  await owner.attempt.create({ data: { itemId: item.id, doneOn: T0, result: "CLEAN", minutes: 20, confidence: 4, note: "Owner's private note" } });
  await owner.setting.create({ data: { startDate: T0, lowEnergyDates: [] } });
  return live;
}

async function snapshot(db: PrismaClient) {
  return JSON.stringify(await exportBackup(db, OWNER_WORKSPACE_ID, T0));
}

describe("demo sessions on a real database", { timeout: 60_000 }, () => {
  let demo: PrismaClient;
  beforeEach(async () => {
    demo = await freshDb();
  });

  it("creates a session with only the token's hash stored, and a starter workspace", async () => {
    const { token, session: s } = await session.createDemoSession(demo, { ...IP, now: T0 });
    const row = await demo.demoSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect(row.tokenHash).toBe(hashDemoToken(token));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row.ipHash).not.toContain("203.0.113.7");
    expect(row.expiresAt).toEqual(new Date(T0.getTime() + DEMO.lifetimeMs));
    const items = await demo.item.count({ where: { workspaceId: s.workspaceId } });
    expect(items).toBeGreaterThan(400);
    expect(await demo.setting.count({ where: { workspaceId: s.workspaceId } })).toBe(1);
  });

  it("resolves a token to its own workspace only, and rejects everything else", async () => {
    const a = await session.createDemoSession(demo, { ...IP, now: T0 });
    const b = await session.createDemoSession(demo, { ...IP, now: T0 });
    expect(a.session.workspaceId).not.toBe(b.session.workspaceId);

    const ra = await session.resolveDemoSession(demo, a.token, min(1));
    expect(ra.ok && ra.session.workspaceId).toBe(a.session.workspaceId);
    expect(await session.resolveDemoSession(demo, undefined, min(1))).toEqual({ ok: false, reason: "malformed" });
    expect(await session.resolveDemoSession(demo, "garbage", min(1))).toEqual({ ok: false, reason: "malformed" });
    expect(await session.resolveDemoSession(demo, "A".repeat(43), min(1))).toEqual({ ok: false, reason: "unknown" });
    // The stored hash is not a usable token
    const row = await demo.demoSession.findUniqueOrThrow({ where: { id: a.session.sessionId } });
    expect((await session.resolveDemoSession(demo, row.tokenHash!.slice(0, 43), min(1))).ok).toBe(false);
  });

  it("expires on idle and at the absolute end; activity never moves the end", async () => {
    const { token, session: s } = await session.createDemoSession(demo, { ...IP, now: T0 });
    // Active every 15 minutes for the whole hour
    for (const m of [15, 30, 45, 59]) expect((await session.resolveDemoSession(demo, token, min(m))).ok).toBe(true);
    const row = await demo.demoSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect(row.expiresAt).toEqual(s.expiresAt);
    expect(await session.resolveDemoSession(demo, token, min(60))).toEqual({ ok: false, reason: "expired" });

    const idle = await session.createDemoSession(demo, { ...IP, now: T0 });
    expect(await session.resolveDemoSession(demo, idle.token, min(21))).toEqual({ ok: false, reason: "idle" });
    // A rejected request doesn't revive it
    const idleRow = await demo.demoSession.findUniqueOrThrow({ where: { id: idle.session.sessionId } });
    expect(idleRow.lastActiveAt).toEqual(T0);
  });

  it("isolates visitors: reads, writes, deletes, counts and cross-workspace references", async () => {
    const a = await session.createDemoSession(demo, { ...IP, now: T0 });
    const b = await session.createDemoSession(demo, { ...IP, now: T0 });
    const dbA = scopedClient(demo, a.session.workspaceId);
    const dbB = scopedClient(demo, b.session.workspaceId);

    const secret = await dbB.item.create({ data: { key: "custom:b", track: "DSA", kind: "PROBLEM", title: "B's secret", mode: "DESK", estMinutes: 10, order: 1 } });
    const bAttempt = await dbB.attempt.create({ data: { itemId: secret.id, doneOn: T0, result: "CLEAN", minutes: 5, confidence: 3, note: "B's note" } });

    // Reads by id, by filter, in aggregates and nested includes
    expect(await dbA.item.findUnique({ where: { id: secret.id } })).toBeNull();
    expect(await dbA.item.findFirst({ where: { title: "B's secret" } })).toBeNull();
    expect(await dbA.attempt.findFirst({ where: { note: "B's note" } })).toBeNull();
    expect(await dbA.item.count()).toBe((await dbB.item.count()) - 1);
    const groups = await dbA.attempt.groupBy({ by: ["workspaceId"], _count: true });
    expect(groups.map((g) => g.workspaceId)).toEqual([a.session.workspaceId]);
    const withNested = await dbA.item.findMany({ include: { attempts: true } });
    expect(withNested.flatMap((i) => i.attempts).some((x) => x.note === "B's note")).toBe(false);

    // Writes and deletes by B's ids do nothing
    expect((await dbA.item.updateMany({ where: { id: secret.id }, data: { title: "pwned" } })).count).toBe(0);
    expect((await dbA.item.deleteMany({ where: { id: secret.id } })).count).toBe(0);
    expect((await dbA.attempt.deleteMany({ where: { id: bAttempt.id } })).count).toBe(0);
    await expect(dbA.item.update({ where: { id: secret.id }, data: { title: "pwned" } })).rejects.toThrow();
    await expect(dbA.item.delete({ where: { id: secret.id } })).rejects.toThrow();

    // Supplying B's workspaceId is overwritten; pointing an A attempt at B's item fails the composite key
    const forged = await dbA.item.create({ data: { key: "custom:forged", workspaceId: b.session.workspaceId, track: "DSA", kind: "PROBLEM", title: "x", mode: "DESK", estMinutes: 5, order: 1 } });
    expect(forged.workspaceId).toBe(a.session.workspaceId);
    await expect(dbA.attempt.create({ data: { itemId: secret.id, doneOn: T0, result: "CLEAN", minutes: 5, confidence: 3 } })).rejects.toThrow();

    expect((await dbB.item.findUniqueOrThrow({ where: { id: secret.id } })).title).toBe("B's secret");
  });

  it("reset restores the starter, removes the visitor's changes, keeps the end time and leaves others alone", async () => {
    const a = await session.createDemoSession(demo, { ...IP, now: T0 });
    const b = await session.createDemoSession(demo, { ...IP, now: T0 });
    const dbA = scopedClient(demo, a.session.workspaceId);
    const dbB = scopedClient(demo, b.session.workspaceId);
    const starterCount = await dbA.item.count();
    const oldIds = new Set((await dbA.item.findMany({ select: { id: true } })).map((i) => i.id));
    const bBefore = await dbB.item.count();

    const mine = await dbA.item.create({ data: { key: "custom:mine", track: "HLD", kind: "CONCEPT", title: "visitor's item", mode: "DESK", estMinutes: 5, order: 99 } });
    await dbA.attempt.create({ data: { itemId: mine.id, doneOn: T0, result: "CLEAN", minutes: 5, confidence: 3, note: "visitor note" } });
    await dbA.setting.updateMany({ data: { lowEnergyDates: ["2026-12-07:off"] } });

    await session.resetDemoWorkspace(demo, a.session.sessionId, min(10));
    expect(await dbA.item.count()).toBe(starterCount);
    expect(await dbA.item.findFirst({ where: { key: "custom:mine" } })).toBeNull();
    expect(await dbA.attempt.findFirst({ where: { note: "visitor note" } })).toBeNull();
    expect((await dbA.setting.findFirstOrThrow()).lowEnergyDates).toEqual([]);
    // Fresh ids: a stale offline log or open tab can't hit the new rows
    expect((await dbA.item.findMany({ select: { id: true } })).some((i) => oldIds.has(i.id))).toBe(false);
    expect(await dbB.item.count()).toBe(bBefore);
    const row = await demo.demoSession.findUniqueOrThrow({ where: { id: a.session.sessionId } });
    expect(row.expiresAt).toEqual(a.session.expiresAt);

    // Idempotent
    await session.resetDemoWorkspace(demo, a.session.sessionId, min(11));
    expect(await dbA.item.count()).toBe(starterCount);
  });

  it("reset refuses an expired session", async () => {
    const a = await session.createDemoSession(demo, { ...IP, now: T0 });
    await expect(session.resetDemoWorkspace(demo, a.session.sessionId, min(61))).rejects.toMatchObject({ code: "EXPIRED" });
  });

  it("writes are refused once the session is expired, ended or reset away", async () => {
    const a = await session.createDemoSession(demo, { ...IP, now: T0 });
    const dbA = scopedClient(demo, a.session.workspaceId);
    // Live: the guard passes inside a transaction
    await dbA.$transaction(async (tx) => session.lockLiveSession(tx, a.session.workspaceId, min(5)));
    // Past the end: the same guard aborts the transaction before anything is written
    await expect(
      dbA.$transaction(async (tx) => {
        await session.lockLiveSession(tx, a.session.workspaceId, min(61));
        await tx.item.create({ data: { key: "custom:late", track: "DSA", kind: "PROBLEM", title: "late", mode: "DESK", estMinutes: 5, order: 1 } });
      })
    ).rejects.toMatchObject({ code: "EXPIRED" });
    expect(await dbA.item.findFirst({ where: { key: "custom:late" } })).toBeNull();

    // A log aimed at a pre-reset item finds nothing after reset
    const before = await dbA.item.findFirstOrThrow({ where: { status: "TODO" } });
    await session.resetDemoWorkspace(demo, a.session.sessionId, min(5));
    expect(await dbA.item.findUnique({ where: { id: before.id } })).toBeNull();
  });

  it("cleanup deletes expired workspaces, is idempotent, and late writes can't recreate them", async () => {
    const a = await session.createDemoSession(demo, { ...IP, now: T0 });
    const b = await session.createDemoSession(demo, { ...IP, now: min(50) });
    const dbA = scopedClient(demo, a.session.workspaceId);
    const dbB = scopedClient(demo, b.session.workspaceId);
    const bItems = await dbB.item.count();

    const r = await session.sweepDemoSessions(demo, { now: min(61) });
    expect(r.cleaned).toBe(1);
    expect(await demo.workspace.findUnique({ where: { id: a.session.workspaceId } })).toBeNull();
    expect(await demo.item.count({ where: { workspaceId: a.session.workspaceId } })).toBe(0);
    expect(await demo.attempt.count({ where: { workspaceId: a.session.workspaceId } })).toBe(0);
    expect(await demo.review.count({ where: { workspaceId: a.session.workspaceId } })).toBe(0);
    expect(await demo.setting.count({ where: { workspaceId: a.session.workspaceId } })).toBe(0);
    const tomb = await demo.demoSession.findUniqueOrThrow({ where: { id: a.session.sessionId } });
    expect(tomb).toMatchObject({ status: "EXPIRED", tokenHash: null, workspaceId: null });
    expect(await dbB.item.count()).toBe(bItems);

    // The old cookie is dead even though the tombstone exists
    expect(await session.resolveDemoSession(demo, a.token, min(61))).toEqual({ ok: false, reason: "unknown" });
    // Late write straight into the deleted workspace (no guard at all): the foreign key refuses it
    await expect(dbA.item.create({ data: { key: "custom:late", track: "DSA", kind: "PROBLEM", title: "late", mode: "DESK", estMinutes: 5, order: 1 } })).rejects.toThrow();
    await expect(dbA.setting.create({ data: { startDate: T0, lowEnergyDates: [] } })).rejects.toThrow();
    expect(await demo.item.count({ where: { workspaceId: a.session.workspaceId } })).toBe(0);

    // Idempotent and retry-safe
    expect((await session.sweepDemoSessions(demo, { now: min(62) })).cleaned).toBe(0);
    // Tombstones go after a day
    expect((await session.sweepDemoSessions(demo, { now: new Date(min(61).getTime() + DEMO.tombstoneMs + 60_000) })).purged).toBeGreaterThanOrEqual(1);
  });

  it("ending a demo deletes it immediately", async () => {
    const a = await session.createDemoSession(demo, { ...IP, now: T0 });
    await session.endDemoSession(demo, a.session.sessionId, min(3));
    expect(await demo.item.count({ where: { workspaceId: a.session.workspaceId } })).toBe(0);
    expect(await session.resolveDemoSession(demo, a.token, min(4))).toEqual({ ok: false, reason: "unknown" });
    await session.endDemoSession(demo, a.session.sessionId, min(5)); // idempotent
  });

  it("rate-limits creation per IP and caps live demos overall", async () => {
    for (let i = 0; i < DEMO.createLimit; i++) await session.createDemoSession(demo, { ...IP, now: min(i) });
    await expect(session.createDemoSession(demo, { ...IP, now: min(6) })).rejects.toMatchObject({ code: "RATE_LIMITED" });
    // Another network still gets in, until the global cap (6 in this test)
    await session.createDemoSession(demo, { ip: "198.51.100.1", ipSecret: "test-secret", now: min(6) });
    await expect(session.createDemoSession(demo, { ip: "198.51.100.2", ipSecret: "test-secret", now: min(6) })).rejects.toMatchObject({ code: "BUSY" });
    // The window passes
    await session.sweepDemoSessions(demo, { now: min(90) });
    await session.createDemoSession(demo, { ...IP, now: min(90) });
  });

  it("caps what a visitor can add", async () => {
    const a = await session.createDemoSession(demo, { ...IP, now: T0 });
    const dbA = scopedClient(demo, a.session.workspaceId);
    await dbA.item.createMany({
      data: Array.from({ length: DEMO.maxAddedItems }, (_, i) => ({ key: `custom:${i}`, track: "DSA" as const, kind: "PROBLEM", title: `x${i}`, mode: "DESK" as const, estMinutes: 5, order: i })),
    });
    await expect(session.assertDemoCapacity(dbA, a.session.workspaceId, "item")).rejects.toMatchObject({ code: "LIMIT" });
  });
});

describe("the owner's live database", { timeout: 60_000 }, () => {
  it("demo operations refuse to run against it, and its data never changes", async () => {
    const live = await liveDb();
    const before = await snapshot(live);
    await expect(session.sweepDemoSessions(live, { now: min(600) })).rejects.toThrow(/owner's workspace/);
    await expect(session.createDemoSession(live, { ...IP, now: T0 })).rejects.toThrow(/owner's workspace/);
    expect(await snapshot(live)).toBe(before);
    expect(await live.workspace.count()).toBe(1);
  });

  it("a demo workspace can't see the owner's rows even in the same database", async () => {
    const live = await liveDb();
    await live.workspace.create({ data: { id: "ws-visitor" } });
    const visitor = scopedClient(live, "ws-visitor");
    expect(await visitor.item.count()).toBe(0);
    expect(await visitor.attempt.findMany()).toEqual([]);
    expect(await visitor.setting.findFirst()).toBeNull();
    const owner = scopedClient(live, OWNER_WORKSPACE_ID);
    expect(await owner.item.count()).toBe(1);
  });

  it("the backup holds the owner's workspace only", async () => {
    const live = await liveDb();
    await live.workspace.create({ data: { id: "ws-other" } });
    await scopedClient(live, "ws-other").item.create({ data: { key: "x", track: "DSA", kind: "PROBLEM", title: "not the owner's", mode: "DESK", estMinutes: 5, order: 1 } });
    const backup = await exportBackup(live, OWNER_WORKSPACE_ID, T0);
    expect(backup.items.map((i) => i.title)).toEqual(["Owner's private problem"]);
  });

  it("the column default keeps rows written by the previous app version in the owner's workspace", async () => {
    const live = await liveDb();
    // The old client doesn't know workspaceId: it inserts without one
    const row = await live.item.create({ data: { key: "custom:old", track: "DSA", kind: "PROBLEM", title: "old", mode: "DESK", estMinutes: 5, order: 2 } });
    expect(row.workspaceId).toBe(OWNER_WORKSPACE_ID);
  });
});
