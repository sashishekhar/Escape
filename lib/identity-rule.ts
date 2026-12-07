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

export type IdentityKind = "owner" | "demo" | "none";

/**
 *   valid owner session cookie  → owner (wins over a demo cookie: only the owner can have one)
 *   demo cookie, demo enabled   → demo (then validated against the database)
 *   no password set (dev only)  → owner
 *   otherwise                   → none
 */
export function pickIdentity(input: { authOn: boolean; ownerValid: boolean; hasDemoCookie: boolean; demoOn: boolean }): IdentityKind {
  if (input.ownerValid) return "owner";
  if (input.hasDemoCookie && input.demoOn) return "demo";
  if (!input.authOn) return "owner";
  return "none";
}
