import { checkBearer } from "@/lib/auth";
import { sweepDemoSessions } from "@/lib/demo/session";
import { demoEnabled, getDemoPrisma } from "@/lib/prisma";

/**
 * Deletes expired, idle and ended demo workspaces (lib/demo/session.ts sweepDemoSessions).
 * Called by Vercel Cron (vercel.json) with `Authorization: Bearer $CRON_SECRET`; also runs, in small
 * batches, after each new demo starts. Takes no parameters: it decides what's due from the database.
 * Only ever touches the demo database.
 */
export async function GET(request: Request) {
  if (!checkBearer(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!demoEnabled()) return Response.json({ success: true, data: { skipped: "demo disabled" } });

  try {
    const result = await sweepDemoSessions(getDemoPrisma());
    console.info(JSON.stringify({ event: "demo.cleanup", trigger: "cron", ...result }));
    return Response.json({ success: true, data: result });
  } catch (e) {
    // Retry-safe: each batch is one transaction, and expired sessions are refused by time regardless
    console.error(JSON.stringify({ event: "demo.cleanup.failed", trigger: "cron", error: e instanceof Error ? e.name : "unknown" }));
    return Response.json({ success: false, error: "Cleanup failed; it will retry on the next run" }, { status: 500 });
  }
}
