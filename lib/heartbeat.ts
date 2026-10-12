import type { ISODate } from "./dates";

/** Vercel Hobby crons may fire anywhere in their hour (01:00–01:59 UTC = 06:30–07:29 IST); allow margin. */
export const BRIEF_DEADLINE_HOUR_IST = 8;

const HOUR_IST = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" });

export function hourIST(now: Date): number {
  return Number(HOUR_IST.format(now));
}

/**
 * Calm, one-line notice when today's morning brief should have gone out and didn't (roadmap-v1 §0.6).
 * Null when it sent, when it's still early, or when no cron is configured (local dev).
 */
export function briefWarning(args: {
  lastBriefOn: ISODate | null;
  lastBriefError: string | null;
  today: ISODate;
  hour: number;
  cronConfigured: boolean;
}): string | null {
  const { lastBriefOn, lastBriefError, today, hour, cronConfigured } = args;
  if (!cronConfigured || lastBriefOn === today || hour < BRIEF_DEADLINE_HOUR_IST) return null;
  const reason = lastBriefError ? `: ${lastBriefError.slice(0, 140)}` : ". The cron didn't run.";
  return `Morning brief didn't send today${reason}`;
}
