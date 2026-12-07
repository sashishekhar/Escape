"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ExternalLinkIcon } from "lucide-react";
import { toast } from "sonner";
import { undoReview } from "@/app/actions/log";
import { HudLabel, PX_BTN, PixelBar, PixelTag } from "@/components/retro";
import { discardQueued, submitLog } from "@/components/sync/outbox";
import { Button } from "@/components/ui/button";
import type { Flashcard } from "@/lib/data";
import { OUTBOX_KEY, flashcardLog, pendingIds, readOutbox } from "@/lib/outbox";
import { storageKey } from "@/lib/storage-key";
import { TRACK_STYLE } from "@/lib/track-style";
import { TRACK_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ItemLink, isInApp } from "@/components/item-link";

const SWIPE_PX = 80;

/** One card at a time: recall out loud, reveal, then Got it (swipe right) or Shaky (swipe left). */
export function FlashcardDeck({ cards: initial }: { cards: Flashcard[] }) {
  // Snapshot: answered cards drop out of the server list on refresh, which would shift the index
  const [cards, setCards] = useState(initial);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [dx, setDx] = useState(0);
  const startX = useRef<number | null>(null);
  const [pending, startTransition] = useTransition();
  const card = cards[index];

  // A cached page opened offline still lists cards answered earlier on this device; hide those
  useEffect(() => {
    let local: Storage | null = null;
    try {
      local = window.localStorage;
    } catch {}
    const pending = pendingIds(readOutbox(local, storageKey(OUTBOX_KEY)));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- outbox lives in localStorage, read after hydration
    if (pending.size) setCards((cs) => cs.filter((c) => !pending.has(c.reviewId)));
  }, []);

  if (!card) {
    return (
      <div className="pixel-box space-y-2 bg-panel p-8 text-center">
        <p className="font-pixel text-[11px] uppercase text-coin">{cards.length ? "Deck cleared!" : "No cards due"}</p>
        <p className="text-sm text-dim">{cards.length ? "Every card for today is done." : "Cards appear as you clear quests."}</p>
      </div>
    );
  }

  const answer = (gotIt: boolean) =>
    startTransition(async () => {
      const at = index;
      const res = await submitLog(flashcardLog(card.reviewId, gotIt));
      if (res.status === "error") {
        toast.error(res.error);
        setDx(0);
        return;
      }
      // A mis-swipe would restart (or skip ahead in) this card's whole plan, so every answer can be undone
      const undo = async () => {
        if (res.status === "queued") discardQueued(card.reviewId);
        else {
          try {
            const u = await undoReview(card.reviewId);
            if (!u.success) return void toast.error(u.error);
          } catch {
            return void toast.error("No connection. Undo needs the server: try again when you're back online.");
          }
        }
        setIndex(at);
        setRevealed(false);
      };
      const message =
        res.status === "queued" ? res.message : res.nextDueOn ? `Next on ${res.nextDueOn}` : "Mastered: card retired";
      toast(message, { action: { label: "Undo", onClick: () => void undo() } });
      setRevealed(false);
      setDx(0);
      setIndex((i) => i + 1);
    });

  const onTouchEnd = () => {
    if (revealed && Math.abs(dx) > SWIPE_PX) answer(dx > 0);
    else setDx(0);
    startX.current = null;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <HudLabel>
          Card {index + 1}/{cards.length}
        </HudLabel>
        <PixelBar value={index / cards.length} segments={Math.min(cards.length, 20)} fill="bg-rematch" className="flex-1" />
      </div>
      <div
        className={cn(
          "pixel-box min-h-72 touch-pan-y select-none bg-panel p-5",
          dx > SWIPE_PX && "border-dsa",
          dx < -SWIPE_PX && "border-rematch"
        )}
        style={{ transform: `translateX(${dx}px) rotate(${dx / 40}deg)` }}
        onTouchStart={(e) => (startX.current = e.touches[0].clientX)}
        onTouchMove={(e) => startX.current !== null && revealed && setDx(e.touches[0].clientX - startX.current)}
        onTouchEnd={onTouchEnd}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <PixelTag className={TRACK_STYLE[card.track].badge}>{TRACK_LABEL[card.track]}</PixelTag>
          {card.pattern && <span className="text-sm text-dim">{card.pattern}</span>}
          <HudLabel className="ml-auto">
            Lv {card.step + 1}/{card.total}
          </HudLabel>
        </div>
        <p className="mt-5 text-2xl leading-tight text-foreground">{card.title}</p>
        <p className="mt-2 text-sm text-dim">
          {cardPrompt(card)}
        </p>

        {revealed ? (
          <div className="mt-5 whitespace-pre-wrap border-2 border-black bg-ink p-3 text-lg leading-snug text-foreground">
            {card.note || "No note saved. Open the link and skim the solution."}
          </div>
        ) : (
          <Button className={cn(PX_BTN.secondary, "mt-6 h-11 w-full")} onClick={() => setRevealed(true)}>
            ▶ Reveal note
          </Button>
        )}
        {card.url && (
          <ItemLink href={card.url} className="mt-3 inline-flex items-center gap-1 text-sm text-hld hover:underline">
            <ExternalLinkIcon className="size-4" /> {card.url.startsWith("/learn/") ? "Open it and check" : isInApp(card.url) ? "Read problem" : "Open problem"}
          </ItemLink>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button disabled={!revealed || pending} onClick={() => answer(false)} className={cn(PX_BTN.secondary, "h-12 text-rematch")}>
          ◀ Shaky
        </Button>
        <Button disabled={!revealed || pending} onClick={() => answer(true)} className={cn(PX_BTN.primary, "h-12 bg-dsa hover:bg-dsa/85")}>
          Got it ▶
        </Button>
      </div>
      {revealed && <p className="text-center text-sm text-dim md:hidden">Swipe right for Got it, left for Shaky</p>}
    </div>
  );
}

/** What to recall before revealing, by what the card is about */
function cardPrompt(card: { track: string; url: string | null }): string {
  if (card.url?.startsWith("/learn/dsa-")) return "When does this pattern apply? Write its templates in your head, then open it and check.";
  if (card.url?.startsWith("/learn/")) return "Answer its interview questions out loud, then open it and check.";
  if (card.url?.startsWith("/problems/js-")) return "Approach, edge cases, then the code in your head. Say it out loud.";
  if (card.track === "DSA") return "Pattern, key insight, complexity. Say it out loud.";
  if (card.track === "WEBDEV") return "Explain it like an interviewer asked. Say it out loud.";
  if (card.track === "AI") return "What you built or learned, why it works, and one way it fails. Say it out loud.";
  return "Components, bottleneck, tradeoffs. Say it out loud.";
}
