import { execSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "../generated/prisma/client";
import { AccountError, changePassword, createAccount, createOwnerAccount, deleteAccount, logIn, resolveSession, revokeOtherSessions, revokeSession, setPassword } from "./accounts";
import { hashSessionToken } from "./auth";
import { LIMITS } from "./rate-limit";
import { OWNER_WORKSPACE_ID, scopedClient } from "./workspace";

/**
 * Accounts on a real database (PGlite, in process, thrown away after the run; never Neon):
 * sign up, log in, throttles, sessions, isolation between accounts, password changes, deletion.
 */

let schemaSql = "";
const dbs: { pg: PGlite; client: PrismaClient }[] = [];

async function freshDb(): Promise<PrismaClient> {
  const pg = new PGlite();
  await pg.exec(schemaSql);
  const client = new PrismaClient({ adapter: new PrismaPGlite(pg) });
  dbs.push({ pg, client });
  return client;
}

beforeAll(() => {
  schemaSql = execSync("npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}, 120_000);

afterAll(async () => {
  for (const { client, pg } of dbs) {
    await client.$disconnect();
    await pg.close();
  }
});

const T0 = new Date("2026-12-09T06:00:00Z");
const TODAY = "2026-12-09";
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const SECRET = "test-secret";
const signup = (db: PrismaClient, email: string, extra: Partial<Parameters<typeof createAccount>[1]> = {}) =>
  createAccount(db, { email, password: "a long enough passphrase", ip: "203.0.113.7", secret: SECRET, today: TODAY, now: T0, ...extra });
const login = (db: PrismaClient, email: string, password = "a long enough passphrase", ip = "203.0.113.7", now = min(1)) => logIn(db, { email, password, ip, secret: SECRET, now });

async function rejects(p: Promise<unknown>, code: AccountError["code"]) {
  const e = await p.then(
    () => null,
    (err) => err
  );
  expect(e).toBeInstanceOf(AccountError);
  expect((e as AccountError).code).toBe(code);
}

describe("accounts on a real database", { timeout: 60_000 }, () => {
  let db: PrismaClient;
  beforeEach(async () => {
    db = await freshDb();
  });

  it("signs up into a fresh workspace: the generic syllabus, no progress, not onboarded, signed in", async () => {
    const { token, account } = await signup(db, "  New.Player@Example.com ");
    expect(account.email).toBe("new.player@example.com");
    const ws = scopedClient(db, account.workspaceId);
    expect(await ws.item.count()).toBeGreaterThan(400);
    expect(await ws.item.count({ where: { status: { not: "TODO" } } })).toBe(0);
    expect(await ws.attempt.count()).toBe(0);
    // Nothing about the original owner: no walkthroughs of their projects, no personal career plan
    expect(await ws.item.count({ where: { OR: [{ key: { contains: "walkthrough" } }, { title: { contains: "electrical", mode: "insensitive" } }] } })).toBe(0);
    const setting = await ws.setting.findFirstOrThrow();
    expect(setting.studyMode).toBeNull();
    expect(setting.startDate.toISOString().slice(0, 10)).toBe(TODAY);
    // Only the hash is stored
    const user = await db.user.findUniqueOrThrow({ where: { email: "new.player@example.com" } });
    expect(user.passwordHash).not.toContain("passphrase");
    const session = await db.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(session.tokenHash).toBe(hashSessionToken(token));
    expect((await resolveSession(db, token, min(2)))?.workspaceId).toBe(account.workspaceId);
  });

  it("refuses a second account for the same email, and weak passwords", async () => {
    await signup(db, "me@example.com");
    await rejects(signup(db, "ME@example.com"), "EMAIL_TAKEN");
    await rejects(signup(db, "other@example.com", { password: "short" }), "WEAK_PASSWORD");
    expect(await db.user.count()).toBe(1);
    expect(await db.workspace.count()).toBe(1);
  });

  it("keeps two accounts' data apart, whatever ids they pass", async () => {
    const a = await signup(db, "a@example.com");
    const b = await signup(db, "b@example.com", { ip: "198.51.100.2" });
    const dbA = scopedClient(db, a.account.workspaceId);
    const dbB = scopedClient(db, b.account.workspaceId);
    const itemA = await dbA.item.findFirstOrThrow({ where: { track: "DSA" } });
    await dbA.attempt.create({ data: { itemId: itemA.id, doneOn: T0, result: "CLEAN", minutes: 20, confidence: 4, note: "A's private note" } });

    expect(await dbB.item.findUnique({ where: { id: itemA.id } })).toBeNull();
    expect(await dbB.attempt.count()).toBe(0);
    expect((await dbB.item.updateMany({ where: { id: itemA.id }, data: { title: "hijacked" } })).count).toBe(0);
    // B can't log an attempt against A's item (composite foreign key)
    await expect(dbB.attempt.create({ data: { itemId: itemA.id, doneOn: T0, result: "CLEAN", minutes: 1, confidence: 1 } })).rejects.toThrow();
    expect((await dbA.item.findUniqueOrThrow({ where: { id: itemA.id } })).title).toBe(itemA.title);
  });

  it("logs in with the right password only, with the same answer whether or not the email exists", async () => {
    await signup(db, "me@example.com");
    const { token } = await login(db, "ME@example.com ");
    expect(await resolveSession(db, token, min(2))).not.toBeNull();
    await rejects(login(db, "me@example.com", "the wrong passphrase"), "BAD_LOGIN");
    await rejects(login(db, "nobody@example.com"), "BAD_LOGIN");
  });

  it("throttles password guessing per account email, from any IP", async () => {
    await signup(db, "me@example.com");
    for (let i = 0; i < LIMITS.loginEmail.max; i++) {
      await rejects(login(db, "me@example.com", "wrong passphrase!", `198.51.100.${i}`), "BAD_LOGIN");
    }
    // Even the right password is refused until the window passes
    await rejects(login(db, "me@example.com", "a long enough passphrase", "192.0.2.1"), "RATE_LIMITED");
    const later = new Date(min(1).getTime() + LIMITS.loginEmail.windowMs + 60_000);
    expect((await login(db, "me@example.com", "a long enough passphrase", "192.0.2.1", later)).token).toBeTruthy();
    // Buckets hold hashes, not the email or IP
    const buckets = (await db.rateLimitEvent.findMany()).map((e) => e.bucket).join(" ");
    expect(buckets).not.toMatch(/me@example|198\.51/);
  });

  it("throttles signups per IP", async () => {
    for (let i = 0; i < LIMITS.signupIp.max; i++) await signup(db, `p${i}@example.com`);
    await rejects(signup(db, "one-more@example.com"), "RATE_LIMITED");
    expect((await signup(db, "elsewhere@example.com", { ip: "192.0.2.9" })).token).toBeTruthy();
  }, 120_000);

  it("ends sessions: logout, expiry, password change elsewhere", async () => {
    const { token: first } = await signup(db, "me@example.com");
    const { token: second } = await login(db, "me@example.com");
    const me = (await resolveSession(db, second, min(2)))!;

    await revokeSession(db, first);
    expect(await resolveSession(db, first, min(3))).toBeNull();

    const { token: third } = await login(db, "me@example.com");
    await changePassword(db, { userId: me.userId, current: "a long enough passphrase", next: "another long passphrase", keepSessionId: me.sessionId });
    expect(await resolveSession(db, second, min(4))).not.toBeNull();
    expect(await resolveSession(db, third, min(4))).toBeNull();
    await rejects(login(db, "me@example.com"), "BAD_LOGIN");
    expect((await login(db, "me@example.com", "another long passphrase")).token).toBeTruthy();

    // An idle session expires; a used one slides forward
    const idle = new Date(min(4).getTime() + 31 * 86_400_000);
    expect(await resolveSession(db, second, idle)).toBeNull();
  });

  it("signs out the other devices on request", async () => {
    const { token } = await signup(db, "me@example.com");
    const { token: other } = await login(db, "me@example.com");
    const me = (await resolveSession(db, token, min(2)))!;
    expect(await revokeOtherSessions(db, me.userId, me.sessionId)).toBe(1);
    expect(await resolveSession(db, other, min(3))).toBeNull();
    expect(await resolveSession(db, token, min(3))).not.toBeNull();
  });

  it("deletes an account with everything in it, and nothing of anyone else's", async () => {
    const a = await signup(db, "a@example.com");
    const b = await signup(db, "b@example.com");
    const userA = (await resolveSession(db, a.token, min(1)))!;
    await rejects(deleteAccount(db, { userId: userA.userId, password: "wrong passphrase!" }), "BAD_LOGIN");
    await deleteAccount(db, { userId: userA.userId, password: "a long enough passphrase" });

    expect(await db.user.count({ where: { id: userA.userId } })).toBe(0);
    expect(await db.session.count({ where: { userId: userA.userId } })).toBe(0);
    expect(await db.item.count({ where: { workspaceId: a.account.workspaceId } })).toBe(0);
    expect(await db.setting.count({ where: { workspaceId: a.account.workspaceId } })).toBe(0);
    expect(await scopedClient(db, b.account.workspaceId).item.count()).toBeGreaterThan(400);
    expect(await resolveSession(db, b.token, min(2))).not.toBeNull();
  });

  it("links the owner's existing workspace to an account, once; it can't be deleted from the app", async () => {
    await db.workspace.create({ data: { id: OWNER_WORKSPACE_ID } });
    const owner = scopedClient(db, OWNER_WORKSPACE_ID);
    await owner.item.create({ data: { key: "dsa:history", track: "DSA", kind: "PROBLEM", title: "Owner's history", mode: "DESK", estMinutes: 30, order: 1 } });

    await createOwnerAccount(db, { email: "Owner@Example.com", password: "the owner's passphrase" });
    await rejects(createOwnerAccount(db, { email: "other@example.com", password: "the owner's passphrase" }), "OWNER_EXISTS");
    const { token, userId } = await login(db, "owner@example.com", "the owner's passphrase");
    expect((await resolveSession(db, token, min(2)))?.workspaceId).toBe(OWNER_WORKSPACE_ID);
    await rejects(deleteAccount(db, { userId, password: "the owner's passphrase" }), "NOT_FOUND");
    expect(await owner.item.count()).toBe(1);

    // Admin reset: new password works, every session ends
    await setPassword(db, { email: "owner@example.com", password: "a brand new passphrase" });
    expect(await resolveSession(db, token, min(3))).toBeNull();
    expect((await login(db, "owner@example.com", "a brand new passphrase")).token).toBeTruthy();
  });
});
