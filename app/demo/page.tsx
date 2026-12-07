import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PageShell } from "@/components/page-shell";
import { HudLabel } from "@/components/retro";
import { StartDemoButton } from "@/components/demo/demo-controls";
import { DEMO } from "@/lib/demo/config";
import { demoEnabled } from "@/lib/identity-rule";

/** Public entry point for visitors: what the demo is, then one button. */
export default function DemoPage() {
  return (
    <PageShell>
      <div className="mx-auto max-w-md space-y-8 pt-12 text-center sm:pt-20">
        <div className="space-y-4">
          <h1 className="font-pixel text-[30px] leading-none text-coin [text-shadow:4px_4px_0_#000] sm:text-[40px]">ESCAPE</h1>
          <HudLabel className="block text-[10px] text-foreground">Interview prep, planned for you every day</HudLabel>
        </div>
        <div className="pixel-box space-y-4 bg-panel p-5 text-left">
          <p className="text-lg leading-snug">
            Explore Escape in a temporary study workspace with sample data. No registration is required.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-base text-dim">
            <li>Your workspace is private to this browser session and isolated from other visitors.</li>
            <li>
              It ends after {Math.round(DEMO.lifetimeMs / 60_000)} minutes, or {Math.round(DEMO.idleMs / 60_000)} minutes without activity.
              Access stops at that moment, and its data is deleted by a cleanup job soon after.
            </li>
            <li>Please don&apos;t enter sensitive or personal information.</li>
          </ul>
          <Suspense fallback={<StartDemoButton />}>
            <Availability />
          </Suspense>
        </div>
        <p className="text-base text-dim">
          The owner? <Link href="/login" className="underline">Log in</Link>
        </p>
      </div>
    </PageShell>
  );
}

async function Availability() {
  await connection();
  if (!demoEnabled()) return <p className="text-base text-dim">The demo isn&apos;t available right now.</p>;
  return <StartDemoButton />;
}
