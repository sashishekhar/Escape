import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ActionResult } from "./action";
import { countSessions, resolveSession, type Account } from "./accounts";
import { SESSION_COOKIE } from "./auth";
import { DemoError, lockLiveSession, resolveDemoSession, type DemoContext } from "./demo/session";
import { DEMO_COOKIE } from "./demo/token";
import { pickIdentity } from "./identity-rule";
import { demoEnabled, getDemoPrisma, prisma } from "./prisma";
import { ScopeError, scopedClient, type Db, type ScopedClient } from "./workspace";

/**
 * Who is asking, resolved on the server for every page, action and route (never from request data):
 *
 *   valid account session cookie  → that account's workspace in the live database
 *   demo cookie (demo enabled)     → that demo's workspace in the demo database, if the session is live
 *   otherwise                      → denied
 *
 * A signed-in account wins over a demo cookie, and starting a demo is refused while signed in
 * (app/actions/demo.ts). A demo cookie never authenticates as an account.
 */

export interface Scope {
  kind: "user" | "demo";
  workspaceId: string;
  /** Every Item/Attempt/Review/Setting query through this is limited to `workspaceId` (lib/workspace.ts) */
  db: ScopedClient;
  /** The signed-in account (kind "user") */
  account: Account | null;
  demo: DemoContext | null;
}

export type Denied = { denied: "login" | "demo-ended" };

export const getScope = cache(async (): Promise<Scope | Denied> => {
  // Request time only: session checks read the clock, which Cache Components forbids while prerendering
  await connection();
  const jar = await cookies();
  const account = await resolveSession(prisma, jar.get(SESSION_COOKIE)?.value);
  const demoToken = jar.get(DEMO_COOKIE)?.value;
  const kind = pickIdentity({ userValid: !!account, hasDemoCookie: demoToken !== undefined, demoOn: demoEnabled() });

  if (kind === "user" && account) return { kind, workspaceId: account.workspaceId, db: scopedClient(prisma, account.workspaceId), account, demo: null };
  if (kind === "none") return { denied: "login" };

  const resolved = await resolveDemoSession(getDemoPrisma(), demoToken);
  if (!resolved.ok) {
    if (resolved.reason !== "malformed" && resolved.reason !== "unknown") console.info(JSON.stringify({ event: "demo.rejected", reason: resolved.reason }));
    return { denied: "demo-ended" };
  }
  const { session } = resolved;
  return { kind: "demo", workspaceId: session.workspaceId, db: scopedClient(getDemoPrisma(), session.workspaceId), account: null, demo: session };
});

export const isDenied = (s: Scope | Denied): s is Denied => "denied" in s;

/** How this workspace studies (Setting.studyMode); null until onboarding. One query per request. */
export const getStudyMode = cache(async (scope: Scope) => {
  const setting = await scope.db.setting.findFirst({ select: { studyMode: true } });
  return setting?.studyMode ?? null;
});

/** Live sessions of the signed-in account (Account page). */
export async function accountSessionCount(scope: Scope): Promise<number> {
  return scope.account ? countSessions(prisma, scope.account.userId) : 0;
}

/**
 * For pages: the scope, or a redirect to log in / to the demo-ended screen. Every page except
 * onboarding and the account page also needs a chosen study mode, and the auto-planned pages
 * (`scheduler: true`) need the scheduler: self-study accounts go to /study.
 */
export async function requirePageScope(opts: { onboarding?: boolean; scheduler?: boolean } = {}): Promise<Scope> {
  const scope = await getScope();
  if (isDenied(scope)) redirect(scope.denied === "login" ? "/login" : "/demo/ended");
  if (!opts.onboarding) {
    const mode = await getStudyMode(scope);
    if (!mode) redirect("/onboarding");
    if (opts.scheduler && mode !== "SCHEDULER") redirect("/study");
  }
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
