import { Suspense } from "react";
import Link from "next/link";
import { LoginForm } from "@/components/login-form";
import { PageShell } from "@/components/page-shell";
import { HudLabel } from "@/components/retro";

/** Title screen. */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <PageShell>
      <div className="mx-auto max-w-sm space-y-10 pt-16 text-center sm:pt-24">
        <div className="space-y-5">
          <h1 className="font-pixel text-[34px] leading-none text-coin [text-shadow:4px_4px_0_#000] sm:text-[44px]">ESCAPE</h1>
          <HudLabel className="block text-[10px] text-foreground">16 weeks · 5 tracks · 1 offer</HudLabel>
        </div>
        <div className="pixel-box space-y-4 bg-panel p-5 text-left">
          <Suspense>
            <LoginForm next={searchParams.then((p) => (typeof p.next === "string" ? p.next : "/"))} />
          </Suspense>
        </div>
        <p className="animate-blink font-pixel text-[10px] uppercase text-dim">Press start</p>
        <p className="text-base text-dim">
          Not the owner? <Link href="/demo" className="text-coin underline">Try the live demo</Link>
        </p>
      </div>
    </PageShell>
  );
}
