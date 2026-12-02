"use client";

import { useMemo, useState } from "react";
import { ExternalLinkIcon, SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { HudLabel, PX_TOGGLE, PixelTag, PixelTitle } from "@/components/retro";
import type { NoteEntry } from "@/lib/data";
import { RESULT_STYLE } from "@/lib/track-style";
import { TRACK_LABEL, type Track } from "@/lib/types";
import { ItemLink } from "@/components/item-link";

const FILTERS: (Track | "ALL")[] = ["ALL", "DSA", "HLD", "LLD", "WEBDEV", "AI", "CAREER"];

/** Searchable notes, newest note per item, grouped by track → pattern (UiUx §3.5). */
export function NotesBrowser({ notes }: { notes: NoteEntry[] }) {
  const [query, setQuery] = useState("");
  const [track, setTrack] = useState<Track | "ALL">("ALL");

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const latest = new Map<string, NoteEntry & { history: NoteEntry[] }>();
    for (const n of notes) {
      // notes arrive newest first: the first one per item is the current takeaway
      const hit = latest.get(n.itemId);
      if (hit) hit.history.push(n);
      else latest.set(n.itemId, { ...n, history: [] });
    }
    const filtered = [...latest.values()].filter(
      (n) =>
        (track === "ALL" || n.track === track) &&
        (!q || [n.title, n.note, n.pattern ?? "", ...n.history.map((h) => h.note)].some((s) => s.toLowerCase().includes(q)))
    );
    const byGroup = new Map<string, typeof filtered>();
    for (const n of filtered) {
      const key = `${TRACK_LABEL[n.track]} · ${n.pattern ?? "General"}`;
      byGroup.set(key, [...(byGroup.get(key) ?? []), n]);
    }
    return [...byGroup.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [notes, query, track]);

  if (!notes.length) {
    return (
      <div className="pixel-box space-y-2 bg-panel p-8 text-center">
        <p className="font-pixel text-[11px] uppercase text-coin">Journal empty</p>
        <p className="text-sm text-dim">Takeaways you write when clearing quests collect here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="relative">
          <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-dim" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search notes, e.g. two pointers" className="h-11 rounded-none border-2 border-black bg-panel pl-9 text-lg" />
        </div>
        <ToggleGroup
          variant="outline"
          size="sm"
          value={[track]}
          onValueChange={(v) => v[0] && setTrack(v[0] as Track | "ALL")}
          className="flex-wrap"
        >
          {FILTERS.map((f) => (
            <ToggleGroupItem key={f} value={f} className={PX_TOGGLE}>
              {f === "ALL" ? "All" : TRACK_LABEL[f]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {groups.length === 0 && <p className="text-sm text-dim">No notes match.</p>}

      {groups.map(([group, entries]) => (
        <section key={group} className="space-y-2">
          <PixelTitle as="h2">▸ {group}</PixelTitle>
          {entries.map((n) => (
            <article key={n.itemId} className="pixel-box bg-panel p-3">
              <div className="flex items-start gap-2">
                <p className="flex-1 text-lg leading-tight text-foreground">{n.title}</p>
                {n.url && (
                  <ItemLink href={n.url} className="text-dim hover:text-foreground" aria-label="Open">
                    <ExternalLinkIcon className="size-4" />
                  </ItemLink>
                )}
              </div>
              <p className="mt-2 whitespace-pre-wrap border-l-2 border-edge pl-3 text-base leading-snug text-foreground/90">{n.note}</p>
              <div className="mt-3 flex items-center gap-2 text-sm text-dim">
                <PixelTag className={RESULT_STYLE[n.result]}>{n.result}</PixelTag>
                <HudLabel>{n.doneOn}</HudLabel>
                {n.history.length > 0 && <span>· {n.history.length} earlier note{n.history.length > 1 ? "s" : ""}</span>}
              </div>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
