"use client";

import { useState } from "react";
import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { HudLabel, PX_BTN, PX_TOGGLE, PixelTag } from "@/components/retro";
import { ItemLink } from "@/components/item-link";
import { LogSheet, type LogTarget } from "@/components/today/log-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ISODate } from "@/lib/dates";
import type { Library, LibraryItem } from "@/lib/library";
import { RESULT_STYLE, TRACK_STYLE, formatMinutes } from "@/lib/track-style";
import { TRACK_LABEL, type Track } from "@/lib/types";
import { cn } from "@/lib/utils";

const TRACKS: Track[] = ["DSA", "HLD", "LLD", "WEBDEV", "AI", "CAREER"];

const KIND_LABEL: Record<string, string> = {
  PROBLEM: "Problem",
  REVISE: "Revision",
  WATCH: "Video",
  STUDY: "Worked solution",
  RECALL: "Recall",
  IMPLEMENT: "Implement",
  CONCEPT: "Concept",
  CHEATSHEET: "Cheat sheet",
  READ: "Code walkthrough",
  EXERCISE: "JS exercise",
  WALKTHROUGH: "Project task",
  HANDS_ON: "Hands-on",
  MOCK_WATCH: "Mock to watch",
  TASK: "Task",
};

const fmt = (d: ISODate, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });

/** Every quest, one vertical at a time, in roadmap order. Clearing one here logs it like on Today, so Today adjusts. */
export function LibraryView({ library }: { library: Library }) {
  const { today } = library;
  const [track, setTrack] = useState<Track>("DSA");
  const [backlogOnly, setBacklogOnly] = useState(false);
  const [hideCleared, setHideCleared] = useState(false);
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<LogTarget | null>(null);

  const of = (t: Track) => library.items.filter((i) => i.track === t);
  const inTrack = of(track);
  const backlog = inTrack.filter((i) => i.backlog);
  const core = inTrack.filter((i) => i.priority === "CORE" && i.status !== "SKIPPED");
  const q = query.trim().toLowerCase();
  // Already in roadmap order (lib/library.ts): planned day first, then quests the plan doesn't reach, then skipped
  const shown = inTrack.filter(
    (i) =>
      (!backlogOnly || i.backlog) &&
      (!hideCleared || i.status !== "DONE") &&
      (!q || `${i.title} ${i.pattern ?? ""}`.toLowerCase().includes(q))
  );

  const clear = (i: LibraryItem) =>
    setTarget({
      card: { entry: { type: "item", id: i.id, estMinutes: i.estMinutes, done: false }, item: i, review: null },
      elapsedMinutes: null,
      clearTimer: () => {},
    });

  return (
    <div className="space-y-5">
      <nav className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Verticals">
        {TRACKS.map((t) => {
          const items = of(t).filter((i) => i.status !== "SKIPPED");
          const behind = items.filter((i) => i.backlog).length;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTrack(t)}
              aria-pressed={t === track}
              className={cn(
                "pixel-btn relative space-y-1 bg-panel-2 px-2 pt-3 pb-2 text-left text-dim hover:text-foreground",
                t === track && "bg-panel text-foreground ring-2 ring-coin"
              )}
            >
              <span className={cn("absolute inset-x-0 top-0 h-1", TRACK_STYLE[t].bar)} aria-hidden />
              <span className={cn("block font-pixel text-[10px] uppercase", TRACK_STYLE[t].text)}>{TRACK_LABEL[t]}</span>
              <span className="block text-xs">
                {items.filter((i) => i.status === "DONE").length}/{items.length} cleared
              </span>
              {behind > 0 && <span className="block text-xs text-rematch">{behind} in backlog</span>}
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Core cleared" value={`${core.filter((i) => i.status === "DONE").length}/${core.length}`} />
        <Stat label="Backlog" value={String(backlog.length)} sub={formatMinutes(backlog.reduce((n, i) => n + i.estMinutes, 0))} warn={backlog.length > 0} />
        <Stat label="Planned today" value={String(inTrack.filter((i) => i.plannedOn === today && i.status === "TODO").length)} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          multiple
          value={[...(backlogOnly ? ["backlog"] : []), ...(hideCleared ? ["hide"] : [])]}
          onValueChange={(v) => {
            setBacklogOnly(v.includes("backlog"));
            setHideCleared(v.includes("hide"));
          }}
        >
          <ToggleGroupItem value="backlog" className={PX_TOGGLE}>
            Backlog only
          </ToggleGroupItem>
          <ToggleGroupItem value="hide" className={PX_TOGGLE}>
            Hide cleared
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="relative ml-auto w-full sm:w-56">
          <SearchIcon className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-dim" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${TRACK_LABEL[track]}`} aria-label="Search quests" className="pl-8" />
        </div>
      </div>

      <p className="text-sm text-dim">
        In roadmap order, with the day the plan serves each one. To reorder, skip, make bonus or add your own:{" "}
        <Link href={`/tracks/${track}`} className="text-foreground underline-offset-4 hover:underline">
          arrange {TRACK_LABEL[track]}
        </Link>
        .
      </p>

      <ol className="space-y-2">
        {shown.map((i) => (
          <Row key={i.id} item={i} today={today} onClear={() => clear(i)} />
        ))}
      </ol>
      {shown.length === 0 && <p className="py-6 text-center font-pixel text-[10px] uppercase text-dim">Nothing here</p>}

      <LogSheet target={target} onClose={() => setTarget(null)} />
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="pixel-box space-y-1 bg-panel p-2.5">
      <HudLabel>{label}</HudLabel>
      <p className={cn("font-pixel text-[15px] text-foreground", warn && "text-rematch")}>{value}</p>
      {sub && <p className="text-xs text-dim">{sub}</p>}
    </div>
  );
}

function Row({ item: i, today, onClear }: { item: LibraryItem; today: ISODate; onClear: () => void }) {
  const done = i.status === "DONE";
  const open = i.status === "TODO";
  return (
    <li className={cn("pixel-box relative bg-panel p-3 pl-4", !open && "bg-ink")}>
      <span className={cn("absolute inset-y-0 left-0 w-1.5", TRACK_STYLE[i.track].bar)} aria-hidden />
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <PixelTag className={TRACK_STYLE[i.track].badge}>{TRACK_LABEL[i.track]}</PixelTag>
            {i.backlog && <PixelTag className="border-rematch bg-rematch/10 text-rematch">Backlog</PixelTag>}
            {open && i.plannedOn === today && !i.backlog && <PixelTag className="border-coin text-coin">Planned today</PixelTag>}
            {done && <PixelTag className="border-dsa text-dsa">Cleared</PixelTag>}
            {i.lastResult && done && <PixelTag className={RESULT_STYLE[i.lastResult]}>{i.lastResult}</PixelTag>}
            {i.priority === "STRETCH" && <PixelTag className="border-lld text-lld">Bonus</PixelTag>}
            {i.diagnostic && <PixelTag className="border-coin text-coin">Diagnostic</PixelTag>}
            {i.status === "SKIPPED" && <PixelTag className="border-edge text-dim">Skipped</PixelTag>}
          </div>
          {i.url ? (
            <ItemLink href={i.url} className={cn("block text-lg leading-tight text-foreground hover:text-coin", done && "text-dim line-through decoration-2")}>
              {i.title}
            </ItemLink>
          ) : (
            <p className={cn("text-lg leading-tight text-foreground", done && "text-dim line-through decoration-2")}>{i.title}</p>
          )}
          <p className="text-sm text-dim">
            {[KIND_LABEL[i.kind] ?? i.kind, i.pattern, i.mode === "COMMUTE" ? "Learn" : "Do", formatMinutes(i.estMinutes)].filter(Boolean).join(" · ")}
            {done && i.completedOn
              ? ` · cleared ${fmt(i.completedOn)}`
              : i.plannedOn
                ? ` · planned ${fmt(i.plannedOn, { weekday: "short", day: "numeric", month: "short" })}`
                : i.status === "TODO"
                  ? " · after the program"
                  : ""}
          </p>
          {open && i.waitingFor && <p className="text-sm text-dim">Locked · opens the day after: {i.waitingFor}</p>}
        </div>
        {open && !i.waitingFor && (
          <Button className={cn(PX_BTN.primary, "shrink-0")} onClick={onClear}>
            Clear
          </Button>
        )}
      </div>
    </li>
  );
}
