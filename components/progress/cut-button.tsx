"use client";

import { useTransition } from "react";
import { ScissorsIcon } from "lucide-react";
import { toast } from "sonner";
import { cutStretch } from "@/app/actions/backlog";
import { PX_BTN } from "@/components/retro";
import { Button } from "@/components/ui/button";
import type { Track } from "@/lib/types";

export function CutButton({ track, count }: { track: Track; count: number }) {
  const [pending, startTransition] = useTransition();
  const cut = () =>
    startTransition(async () => {
      const res = await cutStretch(track, count);
      if (res.success) toast.success(`Cut ${count} bonus quest${count > 1 ? "s" : ""}. Restore them from Library → arrange anytime.`);
      else toast.error(res.error);
    });
  return (
    <Button onClick={cut} disabled={pending} className={PX_BTN.secondary}>
      <ScissorsIcon /> Cut {count} bonus
    </Button>
  );
}
