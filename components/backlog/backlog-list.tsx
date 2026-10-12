"use client";

import { useState, useTransition } from "react";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpToLineIcon, EyeOffIcon, PlusIcon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { moveItem, setPriority, setSkipped } from "@/app/actions/backlog";
import { HudLabel, PX_BTN, PX_TOGGLE, PixelTag } from "@/components/retro";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ActionResult } from "@/lib/action";
import type { BacklogItem } from "@/lib/data";
import { RESULT_STYLE, formatMinutes } from "@/lib/track-style";
import type { Track } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AddItemSheet } from "./add-item-sheet";
import { ItemLink } from "@/components/item-link";

type View = "OPEN" | "DONE" | "SKIPPED";

const STARS = { EASY: "★", MEDIUM: "★★", HARD: "★★★" } as const;

export function BacklogList({ track, items }: { track: Track; items: BacklogItem[] }) {
  const [view, setView] = useState<View>("OPEN");
  const [adding, setAdding] = useState(false);
  const [pending, startTransition] = useTransition();

  const act = (fn: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.success) toast.error(res.error);
    });

  const open = items.filter((i) => i.status === "TODO");
  const shown = view === "OPEN" ? open : items.filter((i) => i.status === view);
  const counts = { OPEN: open.length, DONE: items.filter((i) => i.status === "DONE").length, SKIPPED: items.filter((i) => i.status === "SKIPPED").length };
  const openMinutes = open.filter((i) => i.priority === "CORE").reduce((n, i) => n + i.estMinutes, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup value={[view]} onValueChange={(v) => v[0] && setView(v[0] as View)}>
          {(["OPEN", "DONE", "SKIPPED"] as View[]).map((v) => (
            <ToggleGroupItem key={v} value={v} className={PX_TOGGLE}>
              {v.charAt(0) + v.slice(1).toLowerCase()} · {counts[v]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button className={cn(PX_BTN.primary, "ml-auto")} onClick={() => setAdding(true)}>
          <PlusIcon /> Add
        </Button>
      </div>
      {view === "OPEN" && <HudLabel>{formatMinutes(openMinutes)} of core work left</HudLabel>}

      <ol className={cn("space-y-3", pending && "opacity-70")}>
        {shown.map((item, idx) => (
          <li key={item.id} className={cn("pixel-box bg-panel p-3", item.status !== "TODO" && "bg-ink")}>
            <div className="flex items-start gap-3">
              {view === "OPEN" && <span className="w-7 pt-1 text-right font-pixel text-[9px] text-dim">{String(idx + 1).padStart(2, "0")}</span>}
              <div className="min-w-0 flex-1 space-y-1.5">
                {item.url ? (
                  <ItemLink href={item.url} className="text-lg leading-tight text-foreground hover:text-coin">
                    {item.title}
                  </ItemLink>
                ) : (
                  <p className="text-lg leading-tight text-foreground">{item.title}</p>
                )}
                <div className="flex flex-wrap items-center gap-1.5 text-sm">
                  {item.pattern && <span className="text-dim">{item.pattern}</span>}
                  {item.difficulty && <span className="text-coin">{STARS[item.difficulty as keyof typeof STARS]}</span>}
                  <PixelTag className="border-edge text-dim">{item.mode === "COMMUTE" ? "Commute" : "Desk"}</PixelTag>
                  {item.priority === "STRETCH" && <PixelTag className="border-lld text-lld">Bonus</PixelTag>}
                  {item.diagnostic && <PixelTag className="border-coin text-coin">Diagnostic</PixelTag>}
                  {item.lastResult && <PixelTag className={RESULT_STYLE[item.lastResult]}>{item.lastResult}</PixelTag>}
                  <HudLabel>{formatMinutes(item.estMinutes)}</HudLabel>
                  {item.completedOn && <HudLabel>· {item.completedOn}</HudLabel>}
                </div>
                {item.waitingFor && <p className="text-sm text-dim">Locked · opens the day after: {item.waitingFor}</p>}
              </div>
            </div>

            {item.status !== "DONE" && (
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                {item.status === "TODO" ? (
                  <>
                    <Button className={PX_BTN.icon} aria-label="Move to top" disabled={idx === 0 && item.pinned} onClick={() => act(() => moveItem(item.id, "top"))}>
                      <ArrowUpToLineIcon />
                    </Button>
                    <Button className={PX_BTN.icon} aria-label="Move up" disabled={idx === 0} onClick={() => act(() => moveItem(item.id, "up"))}>
                      <ArrowUpIcon />
                    </Button>
                    <Button className={PX_BTN.icon} aria-label="Move down" disabled={idx === shown.length - 1} onClick={() => act(() => moveItem(item.id, "down"))}>
                      <ArrowDownIcon />
                    </Button>
                    <Button className={PX_BTN.secondary} onClick={() => act(() => setPriority(item.id, item.priority === "CORE" ? "STRETCH" : "CORE"))}>
                      {item.priority === "CORE" ? "Make bonus" : "Make core"}
                    </Button>
                    <Button className={PX_BTN.secondary} onClick={() => act(() => setSkipped(item.id, true))}>
                      <EyeOffIcon /> Skip
                    </Button>
                  </>
                ) : (
                  <Button className={PX_BTN.secondary} onClick={() => act(() => setSkipped(item.id, false))}>
                    <RotateCcwIcon /> Restore
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
      {shown.length === 0 && <p className="py-6 text-center font-pixel text-[10px] uppercase text-dim">Nothing here</p>}

      <AddItemSheet track={track} open={adding} onOpenChange={setAdding} />
    </div>
  );
}
