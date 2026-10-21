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
import { addDays, diffDays, type ISODate } from "@/lib/dates";
import type { Library, LibraryItem } from "@/lib/library";
import { RESULT_STYLE, TRACK_STYLE, formatMinutes } from "@/lib/track-style";
import { TRACK_LABEL, type Track } from "@/lib/types";
import { cn } from "@/lib/utils";

const TRACKS: Track[] = ["DSA", "HLD", "LLD", "WEBDEV", "CAREER"];
type TrackFilter = Track | "ALL";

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

interface Group {
  key: string;
  title: string;
  items: LibraryItem[];
  current: boolean;
}

/** Every quest, grouped by roadmap week. Clearing one here logs it like on Today, so Today adjusts. */
export function LibraryView({ library }: { library: Library }) {
  const { today, startDate } = library;
  const [track, setTrack] = useState<TrackFilter>("ALL");
  const [backlogOnly, setBacklogOnly] = useState(false);
  const [hideCleared, setHideCleared] = useState(false);
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<LogTarget | null>(null);

  const inTrack = library.items.filter((i) => track === "ALL" || i.track === track);
  const backlog = inTrack.filter((i) => i.backlog);
  const core = inTrack.filter((i) => i.priority === "CORE" && i.status !== "SKIPPED");
  const q = query.trim().toLowerCase();
  const shown = inTrack.filter(
    (i) =>
      (!backlogOnly || i.backlog) &&
      (!hideCleared || i.status !== "DONE") &&
      (!q || `${i.title} ${i.pattern ?? ""}`.toLowerCase().includes(q))
  );

  const groups = (() => {
    const byKey = new Map<string, Group>();
    const thisWeek = Math.floor(diffDays(today, startDate) / 7);
    for (const i of shown) {
      let key: string;
      let title: string;
      let current = false;
      if (i.status === "SKIPPED") {
        key = "skipped";
        title = "Skipped";
      } else if (!i.plannedOn) {
        key = "later";
        title = "After the 8 weeks (bonus the plan doesn't reach)";
      } else {
        const w = Math.floor(diffDays(i.plannedOn, startDate) / 7);
        const from = addDays(startDate, w * 7);
        key = `w${w}`;
        title = `Week ${w + 1} · ${fmt(from)} – ${fmt(addDays(from, 6))}`;
        current = w === thisWeek;
      }
      if (!byKey.has(key)) byKey.set(key, { key, title, items: [], current });
      byKey.get(key)!.items.push(i);
    }
    return [...byKey.values()];
  })();

  const clear = (i: LibraryItem) =>
    setTarget({
      card: { entry: { type: "item", id: i.id, estMinutes: i.estMinutes, done: false }, item: i, review: null },
      elapsedMinutes: null,
      clearTimer: () => {},
    });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Core cleared" value={`${core.filter((i) => i.status === "DONE").length}/${core.length}`} />
        <Stat label="Backlog" value={String(backlog.length)} sub={formatMinutes(backlog.reduce((n, i) => n + i.estMinutes, 0))} warn={backlog.length > 0} />
        <Stat label="Planned today" value={String(inTrack.filter((i) => i.plannedOn === today && i.status === "TODO").length)} />
      </div>

      <nav className="flex flex-wrap gap-2">
        {(["ALL", ...TRACKS] as TrackFilter[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTrack(t)}
            className={cn(
              "pixel-btn bg-panel-2 px-3 py-2 font-pixel text-[9px] uppercase text-dim hover:text-foreground",
              t === track && "bg-coin text-ink hover:text-ink"
            )}
          >
            {t === "ALL" ? "All" : TRACK_LABEL[t]}
          </button>
        ))}
      </nav>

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
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search quests" className="pl-8" aria-label="Search quests" />
        </div>
      </div>

      {track !== "ALL" && (
        <p className="text-sm text-dim">
          To reorder, skip, make bonus or add your own quests:{" "}
          <Link href={`/tracks/${track}`} className="text-foreground underline-offset-4 hover:underline">
            arrange {TRACK_LABEL[track]}
          </Link>
          .
        </p>
      )}

      {groups.map((g) => (
        <details key={g.key} open={g.current || g.items.some((i) => i.backlog) || backlogOnly || !!q} className="group space-y-2">
          <summary className="flex cursor-pointer list-none items-baseline gap-2 [&::-webkit-details-marker]:hidden">
            <span className="font-pixel text-[11px] uppercase text-foreground">
              <span className="group-open:hidden">▸</span>
              <span className="hidden group-open:inline">▾</span> {g.title}
            </span>
            {g.current && <PixelTag className="border-coin text-coin">This week</PixelTag>}
            <HudLabel className="ml-auto">
              {g.items.filter((i) => i.status === "DONE").length}/{g.items.length} cleared
            </HudLabel>
          </summary>
          <ol className="mt-2 space-y-2">
            {g.items.map((i) => (
              <Row key={i.id} item={i} today={today} onClear={() => clear(i)} />
            ))}
          </ol>
        </details>
      ))}
      {groups.length === 0 && <p className="py-6 text-center font-pixel text-[10px] uppercase text-dim">Nothing here</p>}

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
            {open && i.plannedOn === today && <PixelTag className="border-coin text-coin">Planned today</PixelTag>}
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
            {[KIND_LABEL[i.kind] ?? i.kind, i.pattern, i.mode === "COMMUTE" ? "Commute" : "Desk", formatMinutes(i.estMinutes)].filter(Boolean).join(" · ")}
            {done && i.completedOn ? ` · cleared ${fmt(i.completedOn)}` : i.plannedOn ? ` · planned ${fmt(i.plannedOn, { weekday: "short", day: "numeric", month: "short" })}` : ""}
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
