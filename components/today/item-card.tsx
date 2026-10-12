"use client";

import { useTransition } from "react";
import { BookOpenIcon, ExternalLinkIcon, PlayIcon, SquareIcon, Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { undoItem, undoReview } from "@/app/actions/log";
import { HudLabel, PX_BTN, PixelTag } from "@/components/retro";
import { discardQueued, useOutbox } from "@/components/sync/outbox";
import { Button, buttonVariants } from "@/components/ui/button";
import { pendingIds } from "@/lib/outbox";
import type { Card } from "@/lib/today";
import { REVIEW_STYLE, TRACK_STYLE, formatMinutes } from "@/lib/track-style";
import { TRACK_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useTimer } from "./use-timer";
import { ItemLink, isInApp } from "@/components/item-link";

export function reviewLabel(card: Card): string | null {
  if (!card.review) return null;
  const step = `${card.review.step + 1}/${card.review.total}`;
  return card.review.mode === "DESK" ? `Rematch ${step}` : `Card ${step}`;
}

const STARS = { EASY: "★", MEDIUM: "★★", HARD: "★★★" } as const;

export function ItemCard({
  card,
  onDone,
}: {
  card: Card;
  onDone: (card: Card, elapsedMinutes: number | null, clearTimer: () => void) => void;
}) {
  const { item, entry } = card;
  const timer = useTimer(entry.id);
  const logId = card.review?.id ?? item.id;
  // Cleared on this device but not synced yet (offline): show it as cleared
  const queued = pendingIds(useOutbox()).has(logId) && !entry.done;
  const done = entry.done || queued;
  const [undoing, startUndo] = useTransition();
  const style = card.review ? REVIEW_STYLE : TRACK_STYLE[item.track];
  const label = reviewLabel(card);

  const undo = () =>
    startUndo(async () => {
      if (queued) return discardQueued(logId);
      try {
        const res = await (card.review ? undoReview(card.review.id) : undoItem(item.id));
        if (!res.success) toast.error(res.error);
      } catch {
        // A Server Action can't reach the server offline; say so instead of failing silently
        toast.error("No connection. Undo needs the server: try again when you're back online.");
      }
    });

  return (
    <div className={cn("pixel-box relative flex overflow-hidden bg-panel", done && "bg-ink")}>
      <span className={cn("w-1.5 shrink-0", style.bar, done && "opacity-40")} aria-hidden />
      <div className="min-w-0 flex-1 space-y-2.5 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <PixelTag className={style.badge}>{label ?? TRACK_LABEL[item.track]}</PixelTag>
          {item.diagnostic && !card.review && <PixelTag className="border-coin text-coin">Diagnostic</PixelTag>}
          {item.pattern && <span className="text-sm text-dim">{item.pattern}</span>}
          {item.difficulty && (
            <span className="text-sm text-coin" title={item.difficulty.toLowerCase()}>
              {STARS[item.difficulty as keyof typeof STARS]}
            </span>
          )}
          <HudLabel className="ml-auto">{formatMinutes(entry.estMinutes)}</HudLabel>
        </div>

        <p className={cn("text-lg leading-tight text-foreground", done && "text-dim line-through decoration-2")}>
          {card.review?.mode === "COMMUTE" ? `Recall: ${item.title}` : item.title}
        </p>
        {item.hint && !done && !card.review && <p className="text-sm leading-snug text-dim">{item.hint}</p>}

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {item.url && (
            <ItemLink href={item.url} className={cn(buttonVariants(), PX_BTN.secondary)}>
              {isInApp(item.url) ? (
                <>
                  <BookOpenIcon /> Read
                </>
              ) : (
                <>
                  <ExternalLinkIcon /> Open
                </>
              )}
            </ItemLink>
          )}
          {done ? (
            <>
              <span className="animate-stamp ml-1 inline-block border-2 border-dsa px-2 py-1 font-pixel text-[10px] text-dsa">CLEAR!</span>
              {queued && <PixelTag className="border-rematch text-rematch">Not synced yet</PixelTag>}
              <Button variant="ghost" onClick={undo} disabled={undoing} className={cn(PX_BTN.ghost, "ml-auto")}>
                <Undo2Icon /> Undo
              </Button>
            </>
          ) : (
            <>
              <Button onClick={timer.running ? timer.clear : timer.start} className={cn(PX_BTN.secondary, timer.running && "text-coin")}>
                {timer.running ? <SquareIcon /> : <PlayIcon />}
                {timer.running ? `${timer.elapsedMinutes}m` : "Start"}
              </Button>
              <Button onClick={() => onDone(card, timer.elapsedMinutes, timer.clear)} className={cn(PX_BTN.primary, "ml-auto")}>
                Clear!
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
