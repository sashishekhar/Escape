import type { PrismaClient } from "../generated/prisma/client";
import { hashSessionToken, isWellFormedSessionToken, newSessionToken, sessionExpiry, shouldExtend } from "./auth";
import { toDbDate, type ISODate } from "./dates";
import { hashPassword, normalizeEmail, passwordProblem, verifyPassword } from "./password";
import { LIMITS, RATE_EVENT_TTL_MS, bucketFor, windowStart, type LimitName } from "./rate-limit";
import { buildWorkspaceItems } from "./starter";
import { OWNER_WORKSPACE_ID } from "./workspace";

/**
 * Accounts and sessions in the live database. User, Session and RateLimitEvent aren't workspace data,
 * so this file uses the raw client (allowlisted in lib/scope-guard.test.ts); everything inside a
 * workspace is still written with its explicit workspaceId. Every function takes the client as an
 * argument so the tests run it on PGlite (lib/accounts.test.ts).
 */

type Db = PrismaClient;

export class AccountError extends Error {
  constructor(
    public code: "EMAIL_TAKEN" | "BAD_LOGIN" | "RATE_LIMITED" | "WEAK_PASSWORD" | "NOT_FOUND" | "OWNER_EXISTS",
    message: string
  ) {
    super(message);
  }
}

export interface Account {
  userId: string;
  workspaceId: string;
  email: string;
  name: string | null;
  sessionId: string;
}

/** Weeks of generic career tasks a new account starts with; onboarding re-dates them for the chosen plan. */
const DEFAULT_WEEKS = 16;

// ---------- Rate limits ----------

async function isLimited(db: Db, limit: LimitName, bucket: string, now: Date): Promise<boolean> {
  const n = await db.rateLimitEvent.count({ where: { bucket, createdAt: { gte: windowStart(limit, now) } } });
  return n >= LIMITS[limit].max;
}

async function recordEvents(db: Db, buckets: string[], now: Date) {
  await db.rateLimitEvent.createMany({ data: buckets.map((bucket) => ({ bucket, createdAt: now })) });
}

/** Old events are never counted; drop them now and then (cheap, indexed). */
async function pruneEvents(db: Db, now: Date) {
  await db.rateLimitEvent.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - RATE_EVENT_TTL_MS) } } });
}

const RATE_LIMITED = new AccountError("RATE_LIMITED", "Too many attempts. Try again in a few minutes.");

// ---------- Sessions ----------

async function createSession(db: Pick<Db, "session">, userId: string, now: Date): Promise<string> {
  const token = newSessionToken();
  await db.session.create({ data: { tokenHash: hashSessionToken(token), userId, createdAt: now, lastSeenAt: now, expiresAt: sessionExpiry(now) } });
  return token;
}

/** Cookie token → the signed-in account, or null. Extends the sliding expiry at most daily. */
export async function resolveSession(db: Db, token: string | undefined, now = new Date()): Promise<Account | null> {
  if (!isWellFormedSessionToken(token)) return null;
  const s = await db.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { user: { select: { id: true, workspaceId: true, email: true, name: true } } },
  });
  if (!s || s.expiresAt.getTime() <= now.getTime()) return null;
  if (shouldExtend(s.lastSeenAt, now)) {
    await db.session.updateMany({ where: { id: s.id }, data: { lastSeenAt: now, expiresAt: sessionExpiry(now) } });
  }
  return { userId: s.user.id, workspaceId: s.user.workspaceId, email: s.user.email, name: s.user.name, sessionId: s.id };
}

export async function revokeSession(db: Db, token: string | undefined): Promise<void> {
  if (!isWellFormedSessionToken(token)) return;
  await db.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
}

/** Signs out every other browser (after a password change, or on request). */
export async function revokeOtherSessions(db: Db, userId: string, keepSessionId: string): Promise<number> {
  const { count } = await db.session.deleteMany({ where: { userId, id: { not: keepSessionId } } });
  return count;
}

export async function countSessions(db: Db, userId: string, now = new Date()): Promise<number> {
  return db.session.count({ where: { userId, expiresAt: { gt: now } } });
}

// ---------- Sign up / log in ----------

/**
 * A new account: its workspace, the generic syllabus, a not-yet-onboarded Setting and a session, in one
 * transaction. Throttled per client IP.
 */
export async function createAccount(
  db: Db,
  input: { email: string; password: string; name?: string | null; ip: string; secret: string; today: ISODate; now?: Date }
): Promise<{ token: string; account: Omit<Account, "sessionId"> }> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);
  const problem = passwordProblem(input.password, email);
  if (problem) throw new AccountError("WEAK_PASSWORD", problem);

  const ipBucket = bucketFor("signupIp", input.ip, input.secret);
  if (await isLimited(db, "signupIp", ipBucket, now)) throw RATE_LIMITED;
  // Before the transaction: scrypt is deliberately slow
  const passwordHash = await hashPassword(input.password);

  const result = await db.$transaction(
    async (tx) => {
      if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
        throw new AccountError("EMAIL_TAKEN", "That email already has an account. Log in instead.");
      }
      const workspace = await tx.workspace.create({ data: { createdAt: now }, select: { id: true } });
      const user = await tx.user.create({ data: { email, name: input.name?.trim() || null, passwordHash, workspaceId: workspace.id, createdAt: now } });
      await tx.setting.create({ data: { workspaceId: workspace.id, startDate: toDbDate(input.today), lowEnergyDates: [] } });
      await tx.item.createMany({ data: buildWorkspaceItems(workspace.id, input.today, DEFAULT_WEEKS) });
      const token = await createSession(tx, user.id, now);
      return { token, account: { userId: user.id, workspaceId: workspace.id, email, name: user.name } };
    },
    { timeout: 20_000, maxWait: 10_000 }
  );
  await recordEvents(db, [ipBucket], now);
  return result;
}

/**
 * Email + password → a new session token. Every failure looks the same (no hint whether the email
 * exists), takes the same scrypt time, and counts against both the IP and the email.
 */
export async function logIn(db: Db, input: { email: string; password: string; ip: string; secret: string; now?: Date }): Promise<{ token: string; userId: string }> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);
  const ipBucket = bucketFor("loginIp", input.ip, input.secret);
  const emailBucket = bucketFor("loginEmail", email, input.secret);
  if ((await isLimited(db, "loginIp", ipBucket, now)) || (await isLimited(db, "loginEmail", emailBucket, now))) throw RATE_LIMITED;

  const user = await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  const ok = await verifyPassword(input.password, user?.passwordHash);
  if (!user || !ok) {
    await recordEvents(db, [ipBucket, emailBucket], now);
    throw new AccountError("BAD_LOGIN", "Wrong email or password.");
  }
  await pruneEvents(db, now);
  return { token: await createSession(db, user.id, now), userId: user.id };
}

// ---------- Account management ----------

/** Changes the password and signs out every other browser. */
export async function changePassword(db: Db, input: { userId: string; current: string; next: string; keepSessionId: string }): Promise<void> {
  const user = await db.user.findUnique({ where: { id: input.userId }, select: { email: true, passwordHash: true } });
  if (!user || !(await verifyPassword(input.current, user.passwordHash))) throw new AccountError("BAD_LOGIN", "Your current password is wrong.");
  const problem = passwordProblem(input.next, user.email);
  if (problem) throw new AccountError("WEAK_PASSWORD", problem);
  await db.user.update({ where: { id: input.userId }, data: { passwordHash: await hashPassword(input.next) } });
  await revokeOtherSessions(db, input.userId, input.keepSessionId);
}

/** Deletes the account and everything in its workspace (items, attempts, notes, reviews, sessions). */
export async function deleteAccount(db: Db, input: { userId: string; password: string }): Promise<void> {
  const user = await db.user.findUnique({ where: { id: input.userId }, select: { workspaceId: true, passwordHash: true } });
  if (!user || !(await verifyPassword(input.password, user.passwordHash))) throw new AccountError("BAD_LOGIN", "Wrong password.");
  // The original owner's history is the app's reason to exist: that one is never deleted from the UI
  if (user.workspaceId === OWNER_WORKSPACE_ID) throw new AccountError("NOT_FOUND", "This account can't be deleted from the app.");
  // User → Workspace cascades; the workspace cascades to every row in it
  await db.workspace.delete({ where: { id: user.workspaceId } });
}

// ---------- Admin scripts (scripts/create-owner.ts, scripts/reset-password.ts) ----------

/** Links the original owner's workspace ("owner") to an account. Run once after the migration. */
export async function createOwnerAccount(db: Db, input: { email: string; password: string; name?: string | null }): Promise<void> {
  const email = normalizeEmail(input.email);
  const problem = passwordProblem(input.password, email);
  if (problem) throw new AccountError("WEAK_PASSWORD", problem);
  if (!(await db.workspace.count({ where: { id: OWNER_WORKSPACE_ID } }))) throw new AccountError("NOT_FOUND", `No "${OWNER_WORKSPACE_ID}" workspace in this database`);
  if (await db.user.count({ where: { workspaceId: OWNER_WORKSPACE_ID } })) throw new AccountError("OWNER_EXISTS", "The owner's account already exists");
  await db.user.create({ data: { email, name: input.name?.trim() || null, passwordHash: await hashPassword(input.password), workspaceId: OWNER_WORKSPACE_ID } });
}

/** Sets a new password (there's no reset email) and signs the account out everywhere. */
export async function setPassword(db: Db, input: { email: string; password: string }): Promise<void> {
  const email = normalizeEmail(input.email);
  const problem = passwordProblem(input.password, email);
  if (problem) throw new AccountError("WEAK_PASSWORD", problem);
  const user = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new AccountError("NOT_FOUND", "No account with that email");
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.password) } });
  await db.session.deleteMany({ where: { userId: user.id } });
}
