import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Account sessions. The browser holds a random 256-bit token in an HttpOnly cookie; the database stores
 * only its SHA-256 (Session.tokenHash), so a database leak can't be replayed as a login. Pure helpers here;
 * the database side is lib/accounts.ts.
 */

export const SESSION_COOKIE = "escape_sid";
/** The old single-password cookie (before accounts): cleared on sight */
export const LEGACY_SESSION_COOKIE = "escape_session";
/** Idle sessions end after this long; use pushes it forward (at most daily, see shouldExtend) */
export const SESSION_DAYS = 30;
const DAY_MS = 86_400_000;

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Cheap shape check (the proxy runs it without touching the database). */
export function isWellFormedSessionToken(token: string | undefined | null): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(`escape-session-v2:${token}`).digest("hex");
}

export function sessionExpiry(now: Date): Date {
  return new Date(now.getTime() + SESSION_DAYS * DAY_MS);
}

/** Push the sliding expiry forward at most once a day per session, so reads don't write on every request. */
export function shouldExtend(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= DAY_MS;
}

/**
 * The cookie outlives the session on purpose (browsers cap it at 400 days): the database's sliding
 * expiry decides when a session ends, and it's pushed forward by use, which a cookie set at login can't follow.
 */
export const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 400 * 86_400,
});

/**
 * Non-secret per-account id for the `escape_ns` cookie (lib/storage-key.ts): keeps this account's
 * localStorage apart from anyone else's on the same device. Keyed, so it says nothing about the account.
 */
export function accountStorageNamespace(userId: string, secret: string): string {
  return createHmac("sha256", secret).update(`escape-ns:${userId}`).digest("base64url").slice(0, 12);
}

function safeEqual(a: string, b: string): boolean {
  // Hash first so lengths always match and timing doesn't leak length
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Where to go after logging in: a same-site path only, so `?next=` can't send you off-site.
 * Resolved like a browser would, because `/\evil.com` is read as `//evil.com` (another site).
 */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  try {
    const base = "http://escape.invalid";
    const url = new URL(value, base);
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : "/";
  } catch {
    return "/";
  }
}

/** Bearer check for the cron routes (Vercel sends `Authorization: Bearer $CRON_SECRET`). */
export function checkBearer(header: string | null, secret: string | undefined): boolean {
  return !!secret && !!header && safeEqual(header, `Bearer ${secret}`);
}
