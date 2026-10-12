"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { setDayMode } from "@/app/actions/backlog";
import { PX_TOGGLE } from "@/components/retro";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DAY_MODES, DAY_MODE_LABEL, type DayMode } from "@/lib/day-mode";
import { cn } from "@/lib/utils";

/**
 * Today's mode: Normal, Easy (half budgets), Off (nothing planned) or Interview (warm-up only).
 * A day with an interview round in Jobs starts as Interview by itself.
 */
export function DayModePicker({ mode }: { mode: DayMode }) {
  const [optimistic, setOptimistic] = useOptimistic(mode);
  const [, startTransition] = useTransition();
  const pick = (next: DayMode) =>
    startTransition(async () => {
      setOptimistic(next);
      const res = await setDayMode(next);
      if (!res.success) toast.error(res.error);
    });
  return (
    <ToggleGroup
      variant="outline"
      value={[optimistic]}
      onValueChange={(v) => v[0] && v[0] !== optimistic && pick(v[0] as DayMode)}
      className="w-full"
      aria-label="Today's mode"
    >
      {DAY_MODES.map((m) => (
        <ToggleGroupItem key={m} value={m} className={cn(PX_TOGGLE, "h-8 min-w-0 flex-1 px-0.5 text-[7px] tracking-normal sm:text-[8px]")}>
          {DAY_MODE_LABEL[m]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
