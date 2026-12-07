import { checkBearer } from "@/lib/auth";
import { backupFilename, exportBackup } from "@/lib/backup";
import { getProgress } from "@/lib/data";
import { addDays, toDbDate, todayIST, weekday } from "@/lib/dates";
import { renderMorningEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { getTodayView } from "@/lib/today";
import { OWNER_WORKSPACE_ID, scopedClient } from "@/lib/workspace";

/**
 * Morning brief, triggered by Vercel Cron at 07:00 IST (vercel.json).
 * `?dry=1` returns the rendered HTML instead of sending, for previewing.
 * On Sundays the email also carries a full JSON backup.
 * Owner only: reads the owner's workspace in the live database, never the demo database.
 */
export async function GET(request: Request) {
  if (!checkBearer(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const today = todayIST();
  const dry = !!new URL(request.url).searchParams.get("dry");

  try {
    const yesterday = toDbDate(addDays(today, -1));
    const db = scopedClient(prisma, OWNER_WORKSPACE_ID);
    const [view, progress, attempts] = await Promise.all([
      getTodayView(db, today),
      getProgress(db, today),
      db.attempt.findMany({ where: { doneOn: yesterday }, select: { reviewId: true, minutes: true } }),
    ]);

    const email = renderMorningEmail({
      view,
      tracks: progress.tracks,
      appUrl: process.env.APP_URL ?? new URL(request.url).origin,
      yesterday: {
        items: attempts.filter((a) => !a.reviewId).length,
        reviews: attempts.filter((a) => a.reviewId).length,
        minutes: attempts.reduce((n, a) => n + a.minutes, 0),
      },
    });

    if (dry) return new Response(email.html, { headers: { "Content-Type": "text/html; charset=utf-8" } });

    const to = process.env.EMAIL_TO;
    if (!to || !process.env.RESEND_API_KEY) throw new Error("EMAIL_TO and RESEND_API_KEY must be set");

    // Weekly off-site copy of everything, with no manual step (roadmap-v1 §0.2)
    const attachments =
      weekday(today) === 0
        ? [{ filename: backupFilename(today), content: Buffer.from(JSON.stringify(await exportBackup(prisma, OWNER_WORKSPACE_ID))).toString("base64") }]
        : undefined;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        // Cron retries on the same day won't send twice
        "Idempotency-Key": `escape-morning-${today}`,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Escape <onboarding@resend.dev>",
        to: [to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        attachments,
      }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);

    return Response.json({ success: true, data: { date: today, subject: email.subject, backup: !!attachments } });
  } catch (e) {
    // The caller is the scheduler (bearer-authenticated); the message helps when reading the cron log
    const error = e instanceof Error ? e.message : "Morning brief failed";
    return Response.json({ success: false, error }, { status: 502 });
  }
}
