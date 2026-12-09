"use client";

import { useCallback, useEffect, useState } from "react";
import { storageKey } from "@/lib/storage-key";

// Per identity (lib/storage-key.ts): timers never mix between accounts or demos
const key = (id: string) => storageKey(`escape:timer:${id}`);

/** Start/stop timer per card, persisted in localStorage so it survives reloads and tab switches. */
export function useTimer(id: string) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const saved = localStorage.getItem(key(id));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync from localStorage after hydration
    if (saved) setStartedAt(Number(saved));
  }, [id]);

  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [startedAt]);

  const start = useCallback(() => {
    const t = Date.now();
    localStorage.setItem(key(id), String(t));
    setStartedAt(t);
    setNow(t);
  }, [id]);

  const clear = useCallback(() => {
    localStorage.removeItem(key(id));
    setStartedAt(null);
  }, [id]);

  const elapsedMinutes = startedAt ? Math.max(1, Math.round((now - startedAt) / 60_000)) : null;
  return { running: startedAt !== null, elapsedMinutes, start, clear };
}
