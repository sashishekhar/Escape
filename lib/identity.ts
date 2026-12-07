import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ActionResult } from "./action";
import { SESSION_COOKIE, verifySession } from "./auth";
import { DemoError, lockLiveSession, resolveDemoSession, type DemoContext } from "./demo/session";
import { DEMO_COOKIE } from "./demo/token";
import { pickIdentity } from "./identity-rule";
import { demoEnabled, getDemoPrisma, prisma } from "./prisma";
import { authEnabled } from "./session";
import { OWNER_WORKSPACE_ID, ScopeError, scopedClient, type Db, type ScopedClient } from "./workspace";

/**
 * Who is asking, resolved on the server for every page, action and route (never from request data):
 *
 *   valid owner session cookie  → the owner's workspace in the live database
 *   demo cookie (demo enabled)  → that demo's workspace in the demo database, if the session is live
 *   no password set (dev only)  → owner
 *   otherwise                   → denied
 *
 * A valid owner session wins over a demo cookie (only the owner can have one, so nothing of the owner's
 * can reach a visitor this way), and starting a demo is refused while an owner session is valid
 * (app/actions/demo.ts). A demo cookie never authenticates as the owner.
 */

export interface Scope {
  kind: "owner" | "demo";
  workspaceId: string;
  /** Every Item/Attempt/Review/Setting query through this is limited to `workspaceId` (lib/workspace.ts) */
  db: ScopedClient;
  demo: DemoContext | null;
}

export type Denied = { denied: "login" | "demo-ended" };

export const getScope = cache(async (): Promise<Scope | Denied> => {
  // Request time only: session checks read the clock, which Cache Components forbids while prerendering
  await connection();
  const jar = await cookies();
  const ownerValid = authEnabled() && verifySession(jar.get(SESSION_COOKIE)?.value, process.env.APP_PASSWORD);
  const demoToken = jar.get(DEMO_COOKIE)?.value;
  const kind = pickIdentity({ authOn: authEnabled(), ownerValid, hasDemoCookie: demoToken !== undefined, demoOn: demoEnabled() });

  if (kind === "owner") return { kind, workspaceId: OWNER_WORKSPACE_ID, db: scopedClient(prisma, OWNER_WORKSPACE_ID), demo: null };
  if (kind === "none") return { denied: "login" };

  const resolved = await resolveDemoSession(getDemoPrisma(), demoToken);
  if (!resolved.ok) {
    if (resolved.reason !== "malformed" && resolved.reason !== "unknown") console.info(JSON.stringify({ event: "demo.rejected", reason: resolved.reason }));
    return { denied: "demo-ended" };
  }
  const { session } = resolved;
  return { kind: "demo", workspaceId: session.workspaceId, db: scopedClient(getDemoPrisma(), session.workspaceId), demo: session };
});

export const isDenied = (s: Scope | Denied): s is Denied => "denied" in s;

/** For pages: the scope, or a redirect to log in / to the demo-ended screen. */
export async function requirePageScope(): Promise<Scope> {
  const scope = await getScope();
  if (isDenied(scope)) redirect(scope.denied === "login" ? "/login" : "/demo/ended");
  return scope;
}

/**
 * A write transaction for this scope. For a demo it first locks the session row and re-checks that the
 * session is live, so nothing is written into a workspace that's being reset, has expired or is gone.
 */
export function writeTx<T>(scope: Scope, fn: (tx: Db) => Promise<T>): Promise<T> {
  return scope.db.$transaction(async (tx) => {
    if (scope.kind === "demo") await lockLiveSession(tx, scope.workspaceId);
    return fn(tx);
  });
}

const AUTH_FAILED = { success: false, error: "Session expired. Log in again.", code: "AUTH" } as const;
const DEMO_ENDED = { success: false, error: "This demo has ended. Start a new one to keep exploring.", code: "DEMO_EXPIRED" } as const;

/** For Server Actions and routes: the scope, or the failure to return. */
export async function actionScope(): Promise<Scope | Extract<ActionResult, { success: false }>> {
  const scope = await getScope();
  if (!isDenied(scope)) return scope;
  return scope.denied === "login" ? AUTH_FAILED : DEMO_ENDED;
}

/**
 * Message safe to show for a failed action. Only messages we wrote ourselves (plain Error / DemoError)
 * are shown; database and scoping errors become `fallback`, so no internals reach the browser.
 */
export function failure(e: unknown, fallback: string): Extract<ActionResult, { success: false }> {
  if (e instanceof DemoError) return e.code === "EXPIRED" ? DEMO_ENDED : { success: false, error: e.message };
  if (e instanceof ScopeError) {
    console.error(JSON.stringify({ event: "scope.violation", message: e.message }));
    return { success: false, error: fallback };
  }
  if (e instanceof Error && !e.name.startsWith("PrismaClient") && e.constructor === Error) return { success: false, error: e.message };
  if (e instanceof Error) console.error(JSON.stringify({ event: "action.error", name: e.name }));
  return { success: false, error: fallback };
}
