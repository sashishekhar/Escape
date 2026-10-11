import { checkBearer } from "@/lib/auth";
import { getProgress } from "@/lib/data";
import { addDays, toDbDate, todayIST } from "@/lib/dates";
import { renderMorningEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { getTodayView } from "@/lib/today";

/**
 * Morning brief, triggered by Vercel Cron at 07:00 IST (vercel.json).
 * `?dry=1` returns the rendered HTML instead of sending, for previewing.
 */
export async function GET(request: Request) {
  if (!checkBearer(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const today = todayIST();
  const yesterday = toDbDate(addDays(today, -1));
  const [view, progress, attempts] = await Promise.all([
    getTodayView(today),
    getProgress(today),
    prisma.attempt.findMany({ where: { doneOn: yesterday }, select: { reviewId: true, minutes: true } }),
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

  if (new URL(request.url).searchParams.get("dry")) {
    return new Response(email.html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  const to = process.env.EMAIL_TO;
  if (!to || !process.env.RESEND_API_KEY) {
    return Response.json({ success: false, error: "EMAIL_TO and RESEND_API_KEY must be set" }, { status: 500 });
  }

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
    }),
  });

  if (!res.ok) {
    return Response.json({ success: false, error: `Resend ${res.status}: ${await res.text()}` }, { status: 502 });
  }
  return Response.json({ success: true, data: { date: today, subject: email.subject } });
}
