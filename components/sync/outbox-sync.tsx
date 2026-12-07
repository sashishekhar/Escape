"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PixelTag } from "@/components/retro";
import { clearStaleDemoStorage } from "@/lib/storage-key";
import { replayOutbox, useOutbox } from "./outbox";

const RETRY_MS = 60_000;

/**
 * Replays the offline outbox when the app opens, regains focus or comes back online.
 */
export function OutboxSync() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // Local data of demos that are over (this browser's, or a previous visitor's) goes
    try {
      clearStaleDemoStorage(window.localStorage);
    } catch {}
  }, []);

  useEffect(() => {
    if (pathname === "/login" || pathname.startsWith("/demo")) return;
    const sync = async () => {
      const { sent, dropped } = await replayOutbox();
      if (sent) toast.success(`Synced ${sent} offline log${sent > 1 ? "s" : ""}`);
      if (dropped) toast(`${dropped} offline log${dropped > 1 ? "s were" : " was"} already saved`);
      if (sent || dropped) router.refresh();
    };
    const onVisible = () => document.visibilityState === "visible" && sync();
    sync();
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(sync, RETRY_MS);
    return () => {
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [pathname, router]);

  return null;
}

/** Small amber "waiting to sync" tag while anything is queued. Information, not an alarm. */
export function SyncBadge({ className }: { className?: string }) {
  const queued = useOutbox().length;
  if (!queued) return null;
  return <PixelTag className={className ?? "border-rematch text-rematch"}>{queued} waiting to sync</PixelTag>;
}
