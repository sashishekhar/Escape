import Link from "next/link";
import { SignupForm } from "@/components/auth-forms";
import { PageShell } from "@/components/page-shell";
import { HudLabel } from "@/components/retro";

/** New account: email + password, then onboarding picks how to study. */
export default function SignupPage() {
  return (
    <PageShell>
      <div className="mx-auto max-w-sm space-y-10 pt-12 text-center sm:pt-20">
        <div className="space-y-5">
          <h1 className="font-pixel text-[34px] leading-none text-coin [text-shadow:4px_4px_0_#000] sm:text-[44px]">ESCAPE</h1>
          <HudLabel className="block text-[10px] text-foreground">New player</HudLabel>
        </div>
        <div className="pixel-box space-y-4 bg-panel p-5 text-left">
          <SignupForm />
        </div>
        <p className="text-base text-dim">
          Have an account? <Link href="/login" className="text-coin underline">Log in</Link>
        </p>
      </div>
    </PageShell>
  );
}
