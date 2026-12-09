"use client";

import { useSyncExternalStore } from "react";
import { logAttempt } from "@/app/actions/log";
import { storageKey } from "@/lib/storage-key";
import { todayIST } from "@/lib/dates";
import {
  OUTBOX_KEY,
  enqueue,
  readOutbox,
  replayOutcome,
  targetId,
  writeOutbox,
  type OutboxLog,
} from "@/lib/outbox";

// Device-local store for logs waiting to sync (see lib/outbox.ts). One module-level cache, shared by
// every component through useSyncExternalStore, and kept in step across tabs via the storage event.
// The key is per identity (lib/storage-key.ts): each account's and each demo's queue is kept apart.

const EMPTY: OutboxLog[] = [];
const listeners = new Set<() => void>();
let cache: OutboxLog[] | null = null;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function snapshot(): OutboxLog[] {
  cache ??= readOutbox(storage(), storageKey(OUTBOX_KEY));
  return cache;
}

function save(logs: OutboxLog[]) {
  cache = logs;
  writeOutbox(storage(), logs, storageKey(OUTBOX_KEY));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== storageKey(OUTBOX_KEY)) return;
    cache = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Logs waiting to sync on this device (empty during server render). */
export function useOutbox(): OutboxLog[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

/** Drops a queued log before it was ever sent (Undo on a card cleared offline). */
export function discardQueued(id: string) {
  save(snapshot().filter((l) => targetId(l) !== id));
}

export type SubmitResult =
  | { status: "sent"; nextDueOn: string | null }
  | { status: "queued"; message: string }
  | { status: "error"; error: string };

/**
 * Sends a log, or keeps it on the device when it can't be sent right now.
 * The caller treats "sent" and "queued" the same way: the card counts as cleared.
 */
// `clientId` is sent along with each log but the server ignores it (zod strips unknown keys);
// it only identifies the entry in this device's queue.
export async function submitLog(input: Omit<OutboxLog, "clientId" | "doneOn">): Promise<SubmitResult> {
  const log: OutboxLog = { ...input, clientId: crypto.randomUUID(), doneOn: todayIST() };
  const queue = (message: string): SubmitResult => {
    save(enqueue(snapshot(), log));
    return { status: "queued", message };
  };

  if (navigator.onLine === false) return queue("Saved offline. It syncs when you're back online.");
  try {
    const res = await logAttempt(log);
    if (res.success) return { status: "sent", nextDueOn: res.data?.nextDueOn ?? null };
    if (res.code === "AUTH") return queue("Saved on this device. Log in again to sync it.");
    if (res.code === "DEMO_EXPIRED") {
      // A full load on purpose: every client cache of the ended demo goes with it
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/demo/ended");
      return { status: "error", error: res.error };
    }
    return { status: "error", error: res.error };
  } catch {
    return queue("No connection. Saved offline, it syncs automatically.");
  }
}

let replaying = false;

/**
 * Sends queued logs oldest first. Stops at the first one that can't be sent yet (network, login),
 * so order is kept. Returns how many were sent and how many the server refused for good.
 */
export async function replayOutbox(): Promise<{ sent: number; dropped: number }> {
  const counts = { sent: 0, dropped: 0 };
  if (replaying || navigator.onLine === false) return counts;
  replaying = true;
  try {
    for (const log of snapshot()) {
      let res: Awaited<ReturnType<typeof logAttempt>> | "network-error";
      try {
        res = await logAttempt(log);
      } catch {
        res = "network-error";
      }
      const outcome = replayOutcome(res);
      if (outcome === "keep") break;
      counts[outcome === "sent" ? "sent" : "dropped"]++;
      save(snapshot().filter((l) => l.clientId !== log.clientId));
    }
  } finally {
    replaying = false;
  }
  return counts;
}
