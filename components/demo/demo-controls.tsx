"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { endDemo, forgetDemo, resetDemo, startDemo } from "@/app/actions/demo";
import { PX_BTN, PixelTag } from "@/components/retro";
import { clearCurrentDemoStorage } from "@/lib/storage-key";
import { Button } from "@/components/ui/button";

const localStore = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** Full page loads, so every client cache (router, outbox snapshot) starts over for the new identity. */
const go = (path: string) => window.location.assign(path);

export function StartDemoButton({ label = "▶ Try the live demo" }: { label?: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      disabled={pending}
      className={`${PX_BTN.primary} h-11 w-full`}
      onClick={() =>
        startTransition(async () => {
          const res = await startDemo();
          if (res.success) go("/");
          else toast.error(res.error);
        })
      }
    >
      {pending ? "Setting up your workspace…" : label}
    </Button>
  );
}

/** On the demo-ended screen: drop the dead cookie and this browser's demo data. */
export function ForgetDemo() {
  useEffect(() => {
    forgetDemo()
      .then((res) => {
        if (res.success && !res.data?.live) clearCurrentDemoStorage(localStore());
      })
      .catch(() => {});
  }, []);
  return null;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * Demo bar: time left (information only, the server enforces it), Reset and End.
 * Shows the absolute end; inactivity can end it sooner, which the label says.
 */
export function DemoBar({ expiresAt, idleMinutes }: { expiresAt: string; idleMinutes: number }) {
  const end = new Date(expiresAt).getTime();
  const [now, setNow] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      // Not on the ended page itself: a client clock ahead of the server's would reload it in a loop
      if (t >= end && !window.location.pathname.startsWith("/demo/ended")) go("/demo/ended");
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [end]);

  const reset = () => {
    if (!confirm("Reset the demo? Everything you changed goes, and the sample workspace comes back. The timer keeps running.")) return;
    startTransition(async () => {
      const res = await resetDemo();
      if (res.success) {
        clearCurrentDemoStorage(localStore());
        go("/");
      } else if (res.code === "DEMO_EXPIRED") go("/demo/ended");
      else toast.error(res.error);
    });
  };

  const finish = () => {
    if (!confirm("End the demo? Your demo workspace is deleted now.")) return;
    startTransition(async () => {
      await endDemo();
      clearCurrentDemoStorage(localStore());
      go("/demo/ended?ended=1");
    });
  };

  return (
    <div className="border-b-2 border-black bg-rematch/15">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
        <PixelTag className="border-rematch text-rematch">Demo mode</PixelTag>
        <span className="text-base text-dim" title={`Also ends after ${idleMinutes} minutes without activity`}>
          {now === null ? "…" : `${clock(end - now)} left`} · sample data, deleted when it ends
        </span>
        <span className="ml-auto flex gap-2">
          <Button disabled={pending} className={PX_BTN.ghost} onClick={reset}>
            ↺ Reset
          </Button>
          <Button disabled={pending} className={PX_BTN.ghost} onClick={finish}>
            ■ End demo
          </Button>
        </span>
      </div>
    </div>
  );
}
