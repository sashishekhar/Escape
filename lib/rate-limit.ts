import { createHmac } from "node:crypto";

/**
 * Throttles for the public auth forms. Pure: the rules and the bucket names. Counting happens in
 * lib/accounts.ts against RateLimitEvent rows. Buckets hold only keyed hashes, never an IP or email.
 */

export const LIMITS = {
  /** Failed logins per client IP */
  loginIp: { max: 20, windowMs: 15 * 60_000 },
  /** Failed logins per account email (guessing one account from many IPs) */
  loginEmail: { max: 10, windowMs: 15 * 60_000 },
  /** New accounts per client IP */
  signupIp: { max: 5, windowMs: 60 * 60_000 },
} as const;

export type LimitName = keyof typeof LIMITS;

/** Events older than this are never counted and get pruned. */
export const RATE_EVENT_TTL_MS = 24 * 60 * 60_000;

/** Server secret for the bucket hashes. Fails closed in production if none is set. */
export function authSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.AUTH_SECRET ?? env.CRON_SECRET;
  if (secret) return secret;
  if (env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set");
  return "escape-dev-only-secret";
}

export function bucketFor(limit: LimitName, value: string, secret: string): string {
  return `${limit}:${createHmac("sha256", secret).update(`escape-rate:${limit}:${value}`).digest("base64url").slice(0, 32)}`;
}

/** Window start for a limit: events at or after it count. */
export function windowStart(limit: LimitName, now: Date): Date {
  return new Date(now.getTime() - LIMITS[limit].windowMs);
}
