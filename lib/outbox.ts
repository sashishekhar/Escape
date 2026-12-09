import { diffDays, type ISODate } from "./dates";
import type { Result } from "./types";

/**
 * Offline outbox for logs (roadmap-v1 §0.4). A log that can't reach the server (no signal on the
 * commute) is kept on the device and replayed later. Replays can't double-log: the server only
 * accepts one log per TODO item or PENDING review, so a resend of a log that already got through
 * is refused and dropped here. `clientId` is a device-local id for the queue entry only.
 *
 * This file is framework-free: storage is passed in, so the logic is unit-tested without a browser.
 */

export interface OutboxLog {
  clientId: string;
  itemId?: string;
  reviewId?: string;
  result: Result;
  minutes: number;
  confidence: number;
  note?: string;
  /** IST date the card was cleared on the device */
  doneOn: ISODate;
  /** Cleared in the Study section (its own notes and flashcards) rather than from Today; absent = PLAN */
  source?: "PLAN" | "STUDY";
}

/** Minimal Storage subset, so tests can pass a Map-backed fake. */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const OUTBOX_KEY = "escape:outbox:v1";

/** How far back a replayed log may keep its original date (the server enforces the same limit). */
export const MAX_REPLAY_DAYS = 3;

export function readOutbox(storage: KeyValue | null, key: string = OUTBOX_KEY): OutboxLog[] {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isLog) : [];
  } catch {
    return [];
  }
}

export function writeOutbox(storage: KeyValue | null, logs: OutboxLog[], key: string = OUTBOX_KEY): void {
  try {
    storage?.setItem(key, JSON.stringify(logs));
  } catch {
    // Storage full or blocked: nothing more we can do on this device
  }
}

/** Adds a log, replacing any earlier queued log for the same card (the latest tap wins). */
export function enqueue(logs: OutboxLog[], log: OutboxLog): OutboxLog[] {
  return [...logs.filter((l) => targetId(l) !== targetId(log)), log];
}

export function targetId(log: Pick<OutboxLog, "itemId" | "reviewId">): string {
  return (log.reviewId ?? log.itemId)!;
}

/** Card ids (item or review) with a log waiting to sync; Today shows these as cleared. */
export function pendingIds(logs: OutboxLog[]): Set<string> {
  return new Set(logs.map(targetId));
}

/** Date a replayed log counts for: its own day if recent and not in the future, else today. */
export function replayDate(claimed: ISODate | undefined, today: ISODate): ISODate {
  if (!claimed) return today;
  const age = diffDays(today, claimed);
  return age >= 0 && age <= MAX_REPLAY_DAYS ? claimed : today;
}

/** What to do with a queued log after one replay attempt. */
export type ReplayOutcome = "sent" | "drop" | "keep";

/**
 * - Network failure (thrown) or an expired session: keep it and stop; a later try can succeed.
 * - An ended demo (DEMO_EXPIRED): drop, the workspace it belonged to is gone.
 * - Any other refusal ("already logged" by an earlier send or another device, item deleted): retrying can't help, drop it.
 */
export function replayOutcome(res: { success: boolean; code?: string } | "network-error"): ReplayOutcome {
  if (res === "network-error") return "keep";
  if (res.success) return "sent";
  return res.code === "AUTH" ? "keep" : "drop";
}

/** Flashcard swipe → log: "Got it" is a clean, confident review; "Shaky" restarts the plan. */
export function flashcardLog(reviewId: string, gotIt: boolean): Pick<OutboxLog, "reviewId" | "result" | "confidence" | "minutes"> {
  return { reviewId, result: gotIt ? "CLEAN" : "HINTED", confidence: gotIt ? 4 : 2, minutes: 3 };
}

function isLog(v: unknown): v is OutboxLog {
  if (!v || typeof v !== "object") return false;
  const l = v as Partial<OutboxLog>;
  return typeof l.clientId === "string" && (typeof l.itemId === "string" || typeof l.reviewId === "string") && typeof l.doneOn === "string";
}
