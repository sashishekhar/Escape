import { sameDatabase } from "./demo/config";

/**
 * Pure identity rules, shared by proxy.ts and lib/identity.ts (and unit-tested in lib/identity-rule.test.ts).
 * Kept free of Prisma and next/headers so the proxy can import it.
 */

/** The demo is on only when it has its own database, separate from the live one (DEMO.md). */
export function demoEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const demo = env.DEMO_DATABASE_URL;
  const live = env.DATABASE_URL;
  return !!demo && !!live && !sameDatabase(demo, live);
}

export type IdentityKind = "user" | "demo" | "none";

/**
 *   signed-in account (valid session)  → user (wins over a demo cookie)
 *   demo cookie, demo enabled          → demo (then validated against the demo database)
 *   otherwise                          → none (log in)
 *
 * The proxy can't reach the database, so it passes the cookie's shape as `userValid`; lib/identity.ts
 * passes the real database check.
 */
export function pickIdentity(input: { userValid: boolean; hasDemoCookie: boolean; demoOn: boolean }): IdentityKind {
  if (input.userValid) return "user";
  if (input.hasDemoCookie && input.demoOn) return "demo";
  return "none";
}
