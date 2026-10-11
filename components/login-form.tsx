"use client";

import { use, useActionState } from "react";
import { login, type LoginState } from "@/app/actions/auth";
import { HudLabel, PX_BTN } from "@/components/retro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm({ next }: { next: Promise<string> }) {
  const nextPath = use(next);
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={nextPath} />
      <label className="block space-y-2">
        <HudLabel>Password</HudLabel>
        <Input
          name="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          className="h-11 rounded-none border-2 border-black bg-ink text-lg"
        />
      </label>
      {state.error && <p className="text-base text-rematch">{state.error}</p>}
      <Button type="submit" disabled={pending} className={`${PX_BTN.primary} h-11 w-full`}>
        {pending ? "Loading…" : "▶ Start"}
      </Button>
    </form>
  );
}
