/**
 * Auth is on whenever a password is set, and always in production (fails closed if it's missing).
 * Who the caller is, and which workspace they may touch, is resolved in lib/identity.ts.
 */
export function authEnabled(): boolean {
  return !!process.env.APP_PASSWORD || process.env.NODE_ENV === "production";
}
