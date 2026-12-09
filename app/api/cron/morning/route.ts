import { checkBearer } from "@/lib/auth";
import { backupFilename, exportBackup } from "@/lib/backup";
import { getProgress } from "@/lib/data";
import { addDays, toDbDate, todayIST, weekday } from "@/lib/dates";
import { renderMorningEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { getTodayView } from "@/lib/today";
import { OWNER_WORKSPACE_ID, scopedClient } from "@/lib/workspace";

/**
 * Morning brief, triggered by Vercel Cron at 07:00 IST (vercel.json). One email per account that opted in
 * (Account → Morning brief) and follows the auto-planned program, sent to that account's own address and
 * built from its own workspace only. On Sundays each email also carries that account's JSON backup.
 * `?dry=1` returns one rendered email instead of sending (the original owner's, else the first opted-in one).
 * Live database only, never the demo database.
 */

const SEND_BUDGET_MS = 50_000;

async function render(workspaceId: string, today: string, appUrl: string) {
  const db = scopedClient(prisma, workspaceId);
  const [view, progress, attempts] = await Promise.all([
    getTodayView(db, today),
    getProgress(db, today),
    db.attempt.findMany({ where: { doneOn: toDbDate(addDays(today, -1)), source: "PLAN" }, select: { reviewId: true, minutes: true } }),
  ]);
  return renderMorningEmail({
    view,
    tracks: progress.tracks,
    appUrl,
    yesterday: {
      items: attempts.filter((a) => !a.reviewId).length,
      reviews: attempts.filter((a) => a.reviewId).length,
      minutes: attempts.reduce((n, a) => n + a.minutes, 0),
    },
  });
}

export async function GET(request: Request) {
  if (!checkBearer(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const today = todayIST();
  const dry = !!new URL(request.url).searchParams.get("dry");
  const appUrl = process.env.APP_URL ?? new URL(request.url).origin;

  try {
    const recipients = await prisma.user.findMany({
      where: { workspace: { setting: { is: { emailBrief: true, studyMode: "SCHEDULER" } } } },
      select: { id: true, email: true, workspaceId: true },
      orderBy: { createdAt: "asc" },
    });

    if (dry) {
      const sample = recipients.find((r) => r.workspaceId === OWNER_WORKSPACE_ID) ?? recipients[0];
      if (!sample) return new Response("Nobody has the morning brief switched on.", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
      const email = await render(sample.workspaceId, today, appUrl);
      return new Response(email.html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }

    if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY must be set");
    const started = Date.now();
    let sent = 0;
    const failed: string[] = [];
    for (const r of recipients) {
      // Retry-safe: the idempotency key stops a second send for the same account and day
      if (Date.now() - started > SEND_BUDGET_MS) break;
      try {
        const email = await render(r.workspaceId, today, appUrl);
        // Weekly off-site copy of the account's own data, with no manual step (roadmap-v1 §0.2)
        const attachments =
          weekday(today) === 0
            ? [{ filename: backupFilename(today), content: Buffer.from(JSON.stringify(await exportBackup(prisma, r.workspaceId))).toString("base64") }]
            : undefined;
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `escape-morning-${today}-${r.id}`,
          },
          body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "Escape <onboarding@resend.dev>", to: [r.email], subject: email.subject, html: email.html, text: email.text, attachments }),
        });
        if (!res.ok) throw new Error(`Resend ${res.status}`);
        sent++;
      } catch (e) {
        // Account ids only in the log, never emails
        failed.push(r.id);
        console.error(JSON.stringify({ event: "brief.failed", user: r.id, error: e instanceof Error ? e.message.slice(0, 120) : "unknown" }));
      }
    }
    const result = { date: today, recipients: recipients.length, sent, failed: failed.length };
    return Response.json({ success: failed.length === 0, data: result }, { status: failed.length ? 502 : 200 });
  } catch (e) {
    // The caller is the scheduler (bearer-authenticated); the message helps when reading the cron log
    const error = e instanceof Error ? e.message : "Morning brief failed";
    return Response.json({ success: false, error }, { status: 502 });
  }
}
