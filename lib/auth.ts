import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "escape_session";
export const SESSION_DAYS = 90;

/**
 * Sessions are `<issuedAtMs>.<hmac>` signed with a key derived from APP_PASSWORD,
 * so changing the password logs out every device.
 */
function key(password: string): Buffer {
  return createHash("sha256").update(`escape-session-v1:${password}`).digest();
}

function sign(issuedAt: string, password: string): string {
  return createHmac("sha256", key(password)).update(issuedAt).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  // Hash first so lengths always match and timing doesn't leak length
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function createSession(password: string, now = Date.now()): string {
  const issuedAt = String(now);
  return `${issuedAt}.${sign(issuedAt, password)}`;
}

export function verifySession(token: string | undefined, password: string | undefined, now = Date.now()): boolean {
  if (!token || !password) return false;
  const [issuedAt, sig] = token.split(".");
  if (!issuedAt || !sig || !/^\d+$/.test(issuedAt)) return false;
  const age = now - Number(issuedAt);
  if (age < 0 || age > SESSION_DAYS * 86_400_000) return false;
  return safeEqual(sig, sign(issuedAt, password));
}

export function checkPassword(input: string, password: string | undefined): boolean {
  return !!password && safeEqual(input, password);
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

/** Bearer check for the cron route (Vercel sends `Authorization: Bearer $CRON_SECRET`). */
export function checkBearer(header: string | null, secret: string | undefined): boolean {
  return !!secret && !!header && safeEqual(header, `Bearer ${secret}`);
}
