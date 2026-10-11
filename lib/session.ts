import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "./auth";

/** Auth is on whenever a password is set, and always in production (fails closed if it's missing). */
export function authEnabled(): boolean {
  return !!process.env.APP_PASSWORD || process.env.NODE_ENV === "production";
}

/** Defense in depth for Server Actions: the proxy already gates pages, actions check again. */
export async function hasSession(): Promise<boolean> {
  if (!authEnabled()) return true;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token, process.env.APP_PASSWORD);
}
