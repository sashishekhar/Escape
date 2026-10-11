"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { setLowEnergy } from "@/app/actions/backlog";
import { HudLabel } from "@/components/retro";
import { Switch } from "@/components/ui/switch";

/** "Easy mode": halves today's budgets; reviews + about one DSA problem still show up. */
export function LowEnergyToggle({ on }: { on: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(on);
  const [, startTransition] = useTransition();
  const toggle = (next: boolean) =>
    startTransition(async () => {
      setOptimistic(next);
      const res = await setLowEnergy(next);
      if (!res.success) toast.error(res.error);
    });
  return (
    <label className="flex shrink-0 flex-col items-end gap-2">
      <HudLabel>Easy mode</HudLabel>
      <Switch
        checked={optimistic}
        onCheckedChange={toggle}
        aria-label="Easy mode (low-energy day)"
        className="rounded-none border-2 border-black data-checked:bg-coin **:data-[slot=switch-thumb]:rounded-none"
      />
    </label>
  );
}
