/**
 * Demo policy (DEMO.md). Pure and framework-free, so the rules are unit-tested (lib/demo/config.test.ts).
 * The server is authoritative: the countdown in the banner is only information.
 */

const minutes = (name: string, fallback: number, min: number, max: number) => {
  const n = Number(process.env[name]);
  return (Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : fallback) * 60_000;
};
const count = (name: string, fallback: number, max: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? Math.min(max, n) : fallback;
};

export const DEMO = {
  /** Absolute lifetime from creation. Activity and reset never move it. */
  lifetimeMs: minutes("DEMO_LIFETIME_MINUTES", 60, 5, 24 * 60),
  /** No accepted activity for this long ends the session */
  idleMs: minutes("DEMO_IDLE_MINUTES", 20, 2, 24 * 60),
  /** lastActiveAt is written at most this often per session */
  touchEveryMs: 90_000,
  /** Session creation: at most `createLimit` per client IP per window */
  createLimit: count("DEMO_CREATE_LIMIT", 5, 100),
  createWindowMs: 15 * 60_000,
  /** At most this many live demos at once, across all visitors */
  maxActive: count("DEMO_MAX_ACTIVE", 50, 1000),
  /** Per workspace: items a visitor can add (custom quests + job applications) */
  maxAddedItems: 40,
  /** Per workspace: logged attempts (starter ones included) */
  maxAttempts: 400,
  /** Cleaned-up sessions stay as tombstones (no token, no data) this long, for the rate limit, then go */
  tombstoneMs: 24 * 60 * 60_000,
  /** Workspaces deleted per cleanup transaction, and the time a sweep may take */
  sweepBatch: 10,
  sweepBudgetMs: 8_000,
  /** Workspaces swept opportunistically after each new demo starts (the cron is the backstop) */
  sweepOnCreate: 5,
} as const;

export type DemoStatus = "ACTIVE" | "EXPIRED" | "REVOKED";

export interface DemoTimes {
  status: DemoStatus;
  expiresAt: Date;
  lastActiveAt: Date;
}

export type DemoState = { ok: true } | { ok: false; reason: "revoked" | "expired" | "idle" };

/** When the session ends if nothing else happens: the earlier of the absolute end and the idle timeout. */
export function effectiveExpiry(s: Pick<DemoTimes, "expiresAt" | "lastActiveAt">, idleMs: number = DEMO.idleMs): Date {
  return new Date(Math.min(s.expiresAt.getTime(), s.lastActiveAt.getTime() + idleMs));
}

/** Whether a session may be used right now. */
export function demoState(s: DemoTimes, now: Date, idleMs: number = DEMO.idleMs): DemoState {
  if (s.status === "REVOKED") return { ok: false, reason: "revoked" };
  if (s.status !== "ACTIVE") return { ok: false, reason: "expired" };
  if (now.getTime() >= s.expiresAt.getTime()) return { ok: false, reason: "expired" };
  if (now.getTime() >= s.lastActiveAt.getTime() + idleMs) return { ok: false, reason: "idle" };
  return { ok: true };
}

/** Accepted activity is recorded at most every `touchEveryMs`. Never past the absolute end. */
export function shouldTouch(lastActiveAt: Date, now: Date, touchEveryMs: number = DEMO.touchEveryMs): boolean {
  return now.getTime() - lastActiveAt.getTime() >= touchEveryMs;
}

/** Sessions last active before this are idle-expired. */
export function idleCutoff(now: Date, idleMs: number = DEMO.idleMs): Date {
  return new Date(now.getTime() - idleMs);
}

/**
 * True when two Postgres URLs point at the same database (host without Neon's "-pooler", and database
 * name), so the demo can't be pointed at the live database through its pooled and direct URLs.
 */
export function sameDatabase(a: string, b: string): boolean {
  try {
    const key = (u: string) => {
      const url = new URL(u);
      return `${url.hostname.replace("-pooler.", ".").toLowerCase()}${url.pathname}`;
    };
    return key(a) === key(b);
  } catch {
    // Unparseable: treat as the same, so the demo stays off rather than risk the live database
    return true;
  }
}
