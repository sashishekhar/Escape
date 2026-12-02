"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { startNewCycle } from "@/app/actions/backlog";
import { PX_BTN } from "@/components/retro";
import { Button } from "@/components/ui/button";

export function NewCycleButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      disabled={pending}
      className={PX_BTN.secondary}
      onClick={() => {
        if (!confirm("Start a new cycle of the full program tomorrow? Backlogs, reviews and history all carry on.")) return;
        startTransition(async () => {
          const res = await startNewCycle();
          if (res.success) toast.success("New cycle starts tomorrow");
          else toast.error(res.error);
        });
      }}
    >
      ▶ New cycle
    </Button>
  );
}
