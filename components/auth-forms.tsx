"use client";

import { use, useActionState } from "react";
import { login, signup, type AuthState } from "@/app/actions/auth";
import { HudLabel, PX_BTN } from "@/components/retro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PASSWORD_MIN } from "@/lib/password";

const INPUT = "h-11 rounded-none border-2 border-black bg-ink text-lg";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2">
      <HudLabel>{label}</HudLabel>
      {children}
    </label>
  );
}

export function LoginForm({ next }: { next: Promise<string> }) {
  const nextPath = use(next);
  const [state, action, pending] = useActionState<AuthState, FormData>(login, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={nextPath} />
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" autoFocus required defaultValue={state.email} className={INPUT} />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required className={INPUT} />
      </Field>
      {state.error && <p className="text-base text-rematch">{state.error}</p>}
      <Button type="submit" disabled={pending} className={`${PX_BTN.primary} h-11 w-full`}>
        {pending ? "Loading…" : "▶ Start"}
      </Button>
    </form>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signup, {});
  return (
    <form action={action} className="space-y-4">
      <Field label="Name (optional)">
        <Input name="name" autoComplete="nickname" maxLength={60} defaultValue={state.name} className={INPUT} />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required defaultValue={state.email} className={INPUT} />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} className={INPUT} />
      </Field>
      <p className="text-sm text-dim">At least {PASSWORD_MIN} characters. There&apos;s no reset email, so keep it somewhere safe.</p>
      {state.error && <p className="text-base text-rematch">{state.error}</p>}
      <Button type="submit" disabled={pending} className={`${PX_BTN.primary} h-11 w-full`}>
        {pending ? "Creating…" : "▶ New game"}
      </Button>
    </form>
  );
}
