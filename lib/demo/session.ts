import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { todayIST } from "../dates";
import { OWNER_WORKSPACE_ID } from "../workspace";
import { DEMO, demoState, idleCutoff, shouldTouch } from "./config";
import { buildStarter, insertStarter } from "./starter";
import { hashDemoToken, hashIp, isWellFormedToken, newDemoToken } from "./token";

/**
 * Demo session lifecycle, against the demo database only (lib/prisma.ts getDemoPrisma). Every function
 * takes the client as an argument so the integration tests can run it against a throwaway database.
 *
 * Concurrency model (DEMO.md, "Late writes"):
 * - Every demo write runs in a transaction that first takes FOR SHARE on its session row and re-checks
 *   the session is live (`lockLiveSession`). Reset, End and the cleanup sweep take FOR UPDATE on the
 *   same row. So a write either commits before reset/cleanup starts (and is then wiped by it), or waits
 *   for it and then finds the session gone or reset, and aborts.
 * - Every user-owned row has a foreign key to its Workspace. Once the workspace is deleted, no
 *   straggling insert can recreate data under it: the foreign key rejects it.
 */

type Tx = Prisma.TransactionClient;
const TX = { timeout: 20_000, maxWait: 10_000 } as const;

export class DemoError extends Error {
  constructor(
    public code: "RATE_LIMITED" | "BUSY" | "EXPIRED" | "LIMIT",
    message: string
  ) {
    super(message);
  }
}

/** ISO string cast to `timestamp` (Prisma stores DateTime as UTC in timestamp(3) columns). */
const ts = (d: Date) => d.toISOString();

export interface DemoContext {
  sessionId: string;
  workspaceId: string;
  createdAt: Date;
  expiresAt: Date;
  lastActiveAt: Date;
}

/**
 * Refuses to touch a database that holds the owner's workspace: the demo database never does, so this
 * is the live database by mistake (a misconfigured DEMO_DATABASE_URL). Last line of defense behind the
 * URL check in lib/prisma.ts, run before anything that creates or deletes workspaces.
 */
export async function assertDemoDatabase(db: Pick<PrismaClient, "workspace">): Promise<void> {
  const owner = await db.workspace.count({ where: { id: OWNER_WORKSPACE_ID } });
  if (owner) throw new Error("Refusing to run demo operations: this database holds the owner's workspace");
}

// ---------- Create ----------

export async function createDemoSession(
  db: PrismaClient,
  opts: { ip: string; ipSecret: string; now?: Date }
): Promise<{ token: string; session: DemoContext }> {
  const now = opts.now ?? new Date();
  await assertDemoDatabase(db);
  const token = newDemoToken();
  const ipHash = hashIp(opts.ip, opts.ipSecret);

  const session = await db.$transaction(async (tx) => {
    // Serialise creations so the per-IP limit and the global cap are exact under concurrent clicks
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('escape-demo-create'))`;

    const recent = await tx.demoSession.count({ where: { ipHash, createdAt: { gt: new Date(now.getTime() - DEMO.createWindowMs) } } });
    if (recent >= DEMO.createLimit) throw new DemoError("RATE_LIMITED", "Too many demos started from this network. Try again in a few minutes.");

    const live = await tx.demoSession.count({
      where: { status: "ACTIVE", expiresAt: { gt: now }, lastActiveAt: { gt: idleCutoff(now) } },
    });
    if (live >= DEMO.maxActive) throw new DemoError("BUSY", "The demo is busy right now. Try again in a few minutes.");

    const workspace = await tx.workspace.create({ data: {}, select: { id: true } });
    const created = await tx.demoSession.create({
      data: {
        tokenHash: hashDemoToken(token),
        workspaceId: workspace.id,
        ipHash,
        createdAt: now,
        lastActiveAt: now,
        expiresAt: new Date(now.getTime() + DEMO.lifetimeMs),
      },
    });
    await insertStarter(tx, buildStarter(workspace.id, todayIST(now)));
    return created;
  }, TX);

  return { token, session: toContext(session)! };
}

function toContext(s: { id: string; workspaceId: string | null; createdAt: Date; expiresAt: Date; lastActiveAt: Date }): DemoContext | null {
  if (!s.workspaceId) return null;
  return { sessionId: s.id, workspaceId: s.workspaceId, createdAt: s.createdAt, expiresAt: s.expiresAt, lastActiveAt: s.lastActiveAt };
}

// ---------- Resolve ----------

export type Resolved = { ok: true; session: DemoContext } | { ok: false; reason: "malformed" | "unknown" | "revoked" | "expired" | "idle" };

/**
 * Cookie token → live session, or why not. Records activity (throttled) only for a session that passed
 * every check, so invalid or expired requests never keep anything alive.
 */
export async function resolveDemoSession(db: PrismaClient, token: string | undefined, now = new Date()): Promise<Resolved> {
  if (!isWellFormedToken(token)) return { ok: false, reason: "malformed" };
  const s = await db.demoSession.findUnique({ where: { tokenHash: hashDemoToken(token) } });
  if (!s || !s.workspaceId) return { ok: false, reason: "unknown" };
  const state = demoState(s, now);
  if (!state.ok) return state;

  let lastActiveAt = s.lastActiveAt;
  if (shouldTouch(s.lastActiveAt, now)) {
    // Conditional: never revives a session that expired or was ended in the meantime
    const { count } = await db.demoSession.updateMany({
      where: { id: s.id, status: "ACTIVE", expiresAt: { gt: now }, lastActiveAt: { gt: idleCutoff(now), lt: now } },
      data: { lastActiveAt: now },
    });
    if (count) lastActiveAt = now;
  }
  return { ok: true, session: toContext({ ...s, lastActiveAt })! };
}

// ---------- Locks ----------

/**
 * First statement of every demo write transaction: shared lock on the session row, and proof that it's
 * still live. Throws DemoError("EXPIRED") otherwise, which aborts the transaction.
 */
export async function lockLiveSession(tx: Pick<Tx, "$queryRaw">, workspaceId: string, now = new Date()): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "DemoSession"
    WHERE "workspaceId" = ${workspaceId} AND "status" = 'ACTIVE' AND "cleanedAt" IS NULL
      AND "expiresAt" > ${ts(now)}::timestamp AND "lastActiveAt" > ${ts(idleCutoff(now))}::timestamp
    FOR SHARE`;
  if (!rows.length) throw new DemoError("EXPIRED", "This demo has ended.");
}

/** Exclusive version, for reset and end: waits for in-flight writes, blocks new ones until commit. */
async function lockSessionForUpdate(tx: Tx, sessionId: string, now: Date, requireLive: boolean) {
  await tx.$queryRaw`SELECT "id" FROM "DemoSession" WHERE "id" = ${sessionId} FOR UPDATE`;
  // Read after the lock: this is the committed state no other writer can change until we commit
  const s = await tx.demoSession.findUnique({ where: { id: sessionId } });
  if (!s) throw new DemoError("EXPIRED", "This demo has ended.");
  if (requireLive && (!s.workspaceId || s.cleanedAt || !demoState(s, now).ok)) throw new DemoError("EXPIRED", "This demo has ended.");
  return s;
}

// ---------- Reset ----------

/**
 * Back to the starter workspace. Same session, same absolute end: expiresAt is never touched.
 * Idempotent: running it twice leaves one fresh starter.
 */
export async function resetDemoWorkspace(db: PrismaClient, sessionId: string, now = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    const s = await lockSessionForUpdate(tx, sessionId, now, true);
    const workspaceId = s.workspaceId!;
    // Items cascade to their attempts and reviews; explicit deletes keep it obvious and cheap
    await tx.attempt.deleteMany({ where: { workspaceId } });
    await tx.review.deleteMany({ where: { workspaceId } });
    await tx.item.deleteMany({ where: { workspaceId } });
    await tx.setting.deleteMany({ where: { workspaceId } });
    await insertStarter(tx, buildStarter(workspaceId, todayIST(now)));
  }, TX);
}

// ---------- End ----------

/** The visitor ends their demo: revoked and deleted right away (no wait for the sweep). Idempotent. */
export async function endDemoSession(db: PrismaClient, sessionId: string, now = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    const s = await lockSessionForUpdate(tx, sessionId, now, false);
    await tx.demoSession.update({
      where: { id: s.id },
      data: { status: "REVOKED", revokedAt: now, tokenHash: null, cleanedAt: now },
    });
    if (s.workspaceId) await tx.workspace.deleteMany({ where: { id: s.workspaceId } });
  }, TX);
}

// ---------- Cleanup ----------

export interface SweepResult {
  cleaned: number;
  purged: number;
  batches: number;
  /** More were due than the time budget allowed; the next run continues */
  more: boolean;
}

/**
 * Deletes the workspaces of every session that is past its time, idle, or ended, in small batches.
 * Safe to run concurrently (FOR UPDATE SKIP LOCKED) and to re-run after a failure: a batch is one
 * transaction, so it either fully happens or not at all, and access is denied by time either way.
 */
export async function sweepDemoSessions(
  db: PrismaClient,
  opts: { now?: Date; maxBatches?: number; budgetMs?: number } = {}
): Promise<SweepResult> {
  const now = opts.now ?? new Date();
  await assertDemoDatabase(db);
  const started = Date.now();
  const maxBatches = opts.maxBatches ?? Infinity;
  const budget = opts.budgetMs ?? DEMO.sweepBudgetMs;
  const result: SweepResult = { cleaned: 0, purged: 0, batches: 0, more: false };

  while (true) {
    if (result.batches >= maxBatches || Date.now() - started > budget) {
      result.more = true;
      break;
    }
    const cleaned = await db.$transaction(async (tx) => {
      const due = await tx.$queryRaw<{ id: string; workspaceId: string | null }[]>`
        SELECT "id", "workspaceId" FROM "DemoSession"
        WHERE "cleanedAt" IS NULL
          AND ("status" <> 'ACTIVE' OR "expiresAt" <= ${ts(now)}::timestamp OR "lastActiveAt" <= ${ts(idleCutoff(now))}::timestamp)
        ORDER BY "createdAt"
        LIMIT ${DEMO.sweepBatch}
        FOR UPDATE SKIP LOCKED`;
      if (!due.length) return 0;
      const ids = due.map((d) => d.id);
      // Denied by time already; the status makes it explicit before anything is deleted
      await tx.demoSession.updateMany({ where: { id: { in: ids }, status: "ACTIVE" }, data: { status: "EXPIRED" } });
      await tx.demoSession.updateMany({ where: { id: { in: ids } }, data: { tokenHash: null, cleanedAt: now } });
      const workspaceIds = due.map((d) => d.workspaceId).filter((w): w is string => !!w && w !== OWNER_WORKSPACE_ID);
      if (workspaceIds.length) await tx.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
      return due.length;
    }, TX);
    if (!cleaned) break;
    result.cleaned += cleaned;
    result.batches++;
  }

  // Tombstones only exist for the creation rate limit; past a day they go
  const purged = await db.demoSession.deleteMany({ where: { cleanedAt: { lt: new Date(now.getTime() - DEMO.tombstoneMs) } } });
  result.purged = purged.count;

  // Workspaces whose session row is gone or never got one (a crash between the two inserts can't
  // happen inside the creation transaction, but this keeps the demo database tidy regardless)
  await db.workspace.deleteMany({
    // Never an account's workspace (the demo database has none, but this sweep must not be the thing that finds out)
    where: { id: { not: OWNER_WORKSPACE_ID }, demoSession: { is: null }, user: { is: null }, createdAt: { lt: new Date(now.getTime() - DEMO.lifetimeMs) } },
  });
  return result;
}

// ---------- Limits ----------

/** Per-workspace caps on what a visitor can add, checked inside the write transaction. */
/** The two counts it needs: satisfied by a plain or a workspace-scoped (extended) transaction client. */
type Counts = {
  item: { count(args: { where: Prisma.ItemWhereInput }): PromiseLike<number> };
  attempt: { count(args: { where: Prisma.AttemptWhereInput }): PromiseLike<number> };
};

export async function assertDemoCapacity(tx: Counts, workspaceId: string, kind: "item" | "attempt") {
  if (kind === "item") {
    const added = await tx.item.count({ where: { workspaceId, OR: [{ key: { startsWith: "custom:" } }, { key: { startsWith: "app:" } }] } });
    if (added >= DEMO.maxAddedItems) throw new DemoError("LIMIT", `The demo allows ${DEMO.maxAddedItems} added items. Reset the demo to start over.`);
  } else {
    const n = await tx.attempt.count({ where: { workspaceId } });
    if (n >= DEMO.maxAttempts) throw new DemoError("LIMIT", `The demo allows ${DEMO.maxAttempts} logs. Reset the demo to start over.`);
  }
}
