"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import type { ActionResult } from "@/lib/action";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { DEMO } from "@/lib/demo/config";
import { DemoError, createDemoSession, endDemoSession, resetDemoWorkspace, sweepDemoSessions } from "@/lib/demo/session";
import { DEMO_COOKIE, DEMO_NS_COOKIE, newNamespace } from "@/lib/demo/token";
import { getScope, isDenied } from "@/lib/identity";
import { demoEnabled, getDemoPrisma } from "@/lib/prisma";
import { authEnabled } from "@/lib/session";

/**
 * Demo lifecycle actions (DEMO.md). Server Actions, so Next.js checks the Origin header against the
 * host on every call (CSRF), and the cookie is SameSite=Lax on top. Nothing here trusts an id from the
 * browser: the session comes from the HttpOnly cookie, resolved in lib/identity.ts.
 */

const log = (event: string, data: Record<string, unknown> = {}) => console.info(JSON.stringify({ event, ...data }));

async function clearDemoCookies() {
  const jar = await cookies();
  jar.delete(DEMO_COOKIE);
  jar.delete(DEMO_NS_COOKIE);
}

/** Client IP as Vercel reports it (it overwrites these headers, so the client can't choose them). */
async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

export async function startDemo(): Promise<ActionResult> {
  if (!demoEnabled()) return { success: false, error: "The demo isn't available right now." };
  const ipSecret = process.env.DEMO_SECRET ?? process.env.CRON_SECRET;
  if (!ipSecret) return { success: false, error: "The demo isn't available right now." };

  const jar = await cookies();
  // One identity per browser: the owner previews the demo in a private window
  if (authEnabled() && verifySession(jar.get(SESSION_COOKIE)?.value, process.env.APP_PASSWORD)) {
    return { success: false, error: "You're logged in as the owner. Open the demo in a private window." };
  }
  // Already in a live demo: carry on with it rather than starting another
  const current = await getScope();
  if (!isDenied(current) && current.kind === "demo") return { success: true };

  try {
    const { token, session } = await createDemoSession(getDemoPrisma(), { ip: await clientIp(), ipSecret });
    const cookie = {
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
      maxAge: Math.ceil(DEMO.lifetimeMs / 1000),
    };
    jar.set(DEMO_COOKIE, token, { ...cookie, httpOnly: true });
    // Not secret: lets the browser keep this demo's local data apart (lib/storage-key.ts)
    jar.set(DEMO_NS_COOKIE, newNamespace(), { ...cookie, httpOnly: false });
    log("demo.created", { session: session.sessionId });
    // Opportunistic cleanup of expired demos, after the response (the daily cron is the backstop)
    after(async () => {
      try {
        const r = await sweepDemoSessions(getDemoPrisma(), { maxBatches: DEMO.sweepOnCreate, budgetMs: 8_000 });
        if (r.cleaned || r.purged) log("demo.cleanup", { trigger: "create", ...r });
      } catch (e) {
        log("demo.cleanup.failed", { trigger: "create", error: e instanceof Error ? e.name : "unknown" });
      }
    });
    return { success: true };
  } catch (e) {
    if (e instanceof DemoError) {
      log("demo.create.refused", { code: e.code });
      return { success: false, error: e.message };
    }
    log("demo.create.failed", { error: e instanceof Error ? e.name : "unknown" });
    return { success: false, error: "Could not start the demo. Try again in a moment." };
  }
}

export async function resetDemo(): Promise<ActionResult> {
  const scope = await getScope();
  if (isDenied(scope) || scope.kind !== "demo" || !scope.demo) {
    return { success: false, error: "This demo has ended. Start a new one to keep exploring.", code: "DEMO_EXPIRED" };
  }
  try {
    await resetDemoWorkspace(getDemoPrisma(), scope.demo.sessionId);
    log("demo.reset", { session: scope.demo.sessionId });
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    if (e instanceof DemoError && e.code === "EXPIRED") {
      return { success: false, error: "This demo has ended. Start a new one to keep exploring.", code: "DEMO_EXPIRED" };
    }
    log("demo.reset.failed", { session: scope.demo.sessionId, error: e instanceof Error ? e.name : "unknown" });
    return { success: false, error: "Could not reset the demo. Try again." };
  }
}

/** Ends the demo now: access revoked and its workspace deleted immediately. */
export async function endDemo(): Promise<ActionResult> {
  const scope = await getScope();
  if (!isDenied(scope) && scope.kind === "demo" && scope.demo) {
    try {
      await endDemoSession(getDemoPrisma(), scope.demo.sessionId);
      log("demo.ended", { session: scope.demo.sessionId });
    } catch (e) {
      // Access still ends (cookie gone, session past its time soon); the sweep deletes the data
      log("demo.end.failed", { session: scope.demo.sessionId, error: e instanceof Error ? e.name : "unknown" });
    }
  }
  await clearDemoCookies();
  return { success: true };
}

/** For the demo-ended screen: forget the dead session in this browser (a live one is left alone). */
export async function forgetDemo(): Promise<ActionResult<{ live: boolean }>> {
  const scope = await getScope();
  if (!isDenied(scope) && scope.kind === "demo") return { success: true, data: { live: true } };
  await clearDemoCookies();
  return { success: true, data: { live: false } };
}
