"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BookOpenIcon, ExternalLinkIcon, PlayIcon, SquareIcon, Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { undoItem } from "@/app/actions/log";
import { ItemLink, isInApp } from "@/components/item-link";
import { HudLabel, PX_BTN, PixelBar, PixelTag, PixelTitle } from "@/components/retro";
import { discardQueued, useOutbox } from "@/components/sync/outbox";
import { ItemCard } from "@/components/today/item-card";
import { LogSheet, type LogTarget } from "@/components/today/log-sheet";
import { useTimer } from "@/components/today/use-timer";
import { Button, buttonVariants } from "@/components/ui/button";
import { pendingIds } from "@/lib/outbox";
import type { StudyRematch, StudyRow, StudyTrack } from "@/lib/study";
import type { Card } from "@/lib/today";
import { RESULT_STYLE, TRACK_STYLE, formatMinutes } from "@/lib/track-style";
import { KIND_LABEL, TRACK_LABEL, type Track } from "@/lib/types";
import { cn } from "@/lib/utils";

type Tab = { track: Track; done: number; total: number };
type OnFinish = (card: Card, elapsedMinutes: number | null, clearTimer: () => void) => void;

const TRACK_NAME: Record<Track, string> = { DSA: "DSA", HLD: "HLD", LLD: "LLD", WEBDEV: "WebDev", AI: "AI", CAREER: "Career" };

function toCard(r: StudyRow, rematch?: StudyRematch): Card {
  return {
    entry: { type: rematch ? "review" : "item", id: rematch?.reviewId ?? r.id, estMinutes: rematch?.estMinutes ?? r.estMinutes, done: false },
    item: {
      id: r.id,
      track: r.track,
      kind: r.kind,
      title: r.title,
      url: r.url,
      pattern: r.pattern,
      difficulty: r.difficulty,
      mode: r.mode,
      estMinutes: r.estMinutes,
      hint: r.hint,
      diagnostic: false,
      lastNote: r.lastNote,
    },
    review: rematch ? { id: rematch.reviewId, mode: "DESK", step: rematch.step, total: rematch.total } : null,
  };
}

/** One Study track: progress, Continue, due rematches, and the whole syllabus by section, in any order. */
export function StudyView({ tabs, study }: { tabs: Tab[]; study: StudyTrack }) {
  const [target, setTarget] = useState<LogTarget | null>(null);
  const finish: OnFinish = (card, elapsedMinutes, clearTimer) => setTarget({ card, elapsedMinutes, clearTimer, source: "STUDY" });
  const next = study.groups.flatMap((g) => g.rows).find((r) => r.id === study.continueId) ?? null;
  // Open the section you're in, so the list starts where Continue is
  const openGroup = study.groups.find((g) => g.rows.some((r) => r.id === study.continueId))?.name;

  return (
    <div className="space-y-8">
      <nav className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Tracks">
        {tabs.map((t) => (
          <Link
            key={t.track}
            href={`/study?track=${t.track}`}
            scroll={false}
            aria-current={t.track === study.track ? "page" : undefined}
            className={cn("pixel-btn relative space-y-1 bg-panel-2 px-2 pt-3 pb-2 text-dim hover:text-foreground", t.track === study.track && "bg-panel text-foreground ring-2 ring-coin")}
          >
            <span className={cn("absolute inset-x-0 top-0 h-1", TRACK_STYLE[t.track].bar)} aria-hidden />
            <span className={cn("block font-pixel text-[10px] uppercase", TRACK_STYLE[t.track].text)}>{TRACK_NAME[t.track]}</span>
            <span className="block text-xs">
              {t.done}/{t.total}
            </span>
          </Link>
        ))}
      </nav>

      <section className="pixel-box space-y-2.5 bg-panel p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className={cn("font-pixel text-[11px] uppercase", TRACK_STYLE[study.track].text)}>{TRACK_LABEL[study.track]}</span>
          <HudLabel>
            {study.done}/{study.total} done
          </HudLabel>
        </div>
        <PixelBar value={study.total ? study.done / study.total : 0} fill={TRACK_STYLE[study.track].fill} label={`${TRACK_LABEL[study.track]} progress`} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-base text-dim">
            Studied here: {formatMinutes(study.minutesToday)} today
            {study.doneToday > 0 && ` (${study.doneToday} finished)`} · {formatMinutes(study.minutes)} in all
          </p>
          {study.cardsDue > 0 && (
            <Link href="/study/cards" className={cn(buttonVariants(), PX_BTN.secondary, "text-rematch")}>
              ▶ {study.cardsDue} card{study.cardsDue > 1 ? "s" : ""} due
            </Link>
          )}
        </div>
      </section>

      {next && (
        <section className="space-y-3">
          <PixelTitle as="h2">▸ Continue</PixelTitle>
          <ItemCard card={toCard(next)} onDone={finish} />
          {next.follows && <p className="text-sm text-dim">Follows: {next.follows}</p>}
        </section>
      )}
      {!next && study.total > 0 && <p className="py-4 text-center font-pixel text-[10px] uppercase text-dsa">★ Every item in this track is done</p>}

      {study.rematches.length > 0 && (
        <section className="space-y-3">
          <PixelTitle as="h2">▸ Rematches</PixelTitle>
          {study.rematches.map((m) => (
            <ItemCard key={m.reviewId} card={toCard(m.item, m)} onDone={finish} />
          ))}
        </section>
      )}

      <section className="space-y-3">
        <PixelTitle as="h2">▸ Syllabus</PixelTitle>
        <p className="text-sm text-dim">Any order. Finishing something here counts everywhere; its notes, time and flashcards stay in Study.</p>
        {study.groups.map((g) => (
          <details key={g.name} open={g.name === openGroup} className="group pixel-box bg-panel">
            <summary className="flex cursor-pointer list-none items-center gap-2 p-3 [&::-webkit-details-marker]:hidden">
              <span className="text-dim group-open:hidden">▶</span>
              <span className="hidden text-dim group-open:inline">▼</span>
              <span className={cn("flex-1 text-lg leading-tight", g.done === g.rows.length ? "text-dsa" : "text-foreground")}>{g.name}</span>
              <HudLabel>
                {g.done}/{g.rows.length}
              </HudLabel>
            </summary>
            <ol className="space-y-2 border-t-2 border-ink p-2">
              {g.rows.map((r) => (
                <Row key={r.id} row={r} onFinish={finish} />
              ))}
            </ol>
          </details>
        ))}
      </section>

      <LogSheet target={target} onClose={() => setTarget(null)} />
    </div>
  );
}

function Row({ row: r, onFinish }: { row: StudyRow; onFinish: OnFinish }) {
  const timer = useTimer(r.id);
  // Finished on this device but not synced yet (offline): shown as done
  const queued = pendingIds(useOutbox()).has(r.id) && !r.done;
  const done = r.done || queued;
  const [undoing, startUndo] = useTransition();

  const undo = () =>
    startUndo(async () => {
      if (queued) return discardQueued(r.id);
      try {
        const res = await undoItem(r.id);
        if (!res.success) toast.error(res.error);
      } catch {
        toast.error("No connection. Undo needs the server: try again when you're back online.");
      }
    });

  return (
    <li className={cn("relative bg-panel-2 p-2.5 pl-3.5", done && "bg-ink")}>
      <span className={cn("absolute inset-y-0 left-0 w-1", TRACK_STYLE[r.track].bar, done && "opacity-40")} aria-hidden />
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className={cn("text-lg leading-tight text-foreground", done && "text-dim line-through decoration-2")}>
            {done ? "✓ " : ""}
            {r.title}
          </p>
          <p className="text-sm text-dim">
            {[KIND_LABEL[r.kind] ?? r.kind, r.mode === "COMMUTE" ? "Learn" : "Do", formatMinutes(r.estMinutes)].join(" · ")}
            {r.priority === "STRETCH" && " · bonus"}
            {r.follows && !done && ` · after: ${r.follows}`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {r.doneVia === "PLAN" && <PixelTag className="border-edge text-dim">Done in your plan</PixelTag>}
            {r.lastResult && <PixelTag className={RESULT_STYLE[r.lastResult]}>{r.lastResult.toLowerCase()}</PixelTag>}
            {queued && <PixelTag className="border-rematch text-rematch">Not synced yet</PixelTag>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {r.url && (
            <ItemLink href={r.url} className={cn(buttonVariants(), PX_BTN.secondary)} aria-label={`Open ${r.title}`}>
              {isInApp(r.url) ? <BookOpenIcon /> : <ExternalLinkIcon />}
            </ItemLink>
          )}
          {done ? (
            (r.undoable || queued) && (
              <Button variant="ghost" onClick={undo} disabled={undoing} className={PX_BTN.ghost}>
                <Undo2Icon /> Undo
              </Button>
            )
          ) : (
            <>
              <Button onClick={timer.running ? timer.clear : timer.start} className={cn(PX_BTN.secondary, timer.running && "text-coin")} aria-label={timer.running ? "Stop timer" : "Start timer"}>
                {timer.running ? <SquareIcon /> : <PlayIcon />}
                {timer.running ? `${timer.elapsedMinutes}m` : ""}
              </Button>
              <Button
                onClick={() => onFinish(toCard(r), timer.elapsedMinutes, timer.clear)}
                className={PX_BTN.primary}
              >
                Done
              </Button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
