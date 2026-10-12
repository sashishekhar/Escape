"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpenIcon, ExternalLinkIcon } from "lucide-react";
import { HudLabel, PX_BTN, PixelTitle } from "@/components/retro";
import { buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { TodayView, ViewSection } from "@/lib/today";
import { formatMinutes } from "@/lib/track-style";
import { cn } from "@/lib/utils";
import { ItemCard } from "./item-card";
import { LogSheet, type LogTarget } from "./log-sheet";
import { ItemLink, isInApp, precacheReading } from "@/components/item-link";

type Slot = "commute" | "desk";

/** Game names for the fixed blocks; other sections keep their planner titles. */
const SECTION_NAME: Record<string, string> = {
  contest: "Boss fight",
  retro: "Save point",
  free: "Side quest",
  flashcards: "Quick cards",
  reviews: "Rematches",
  rest: "Rest stop",
  mock: "Boss rush",
  warmup: "Warm-up",
};

export function TodayTabs({ view }: { view: TodayView }) {
  const [tab, setTab] = useState<Slot>("desk");
  const [target, setTarget] = useState<LogTarget | null>(null);
  const hasCommute = view.commute.length > 0;

  // Phone outside desk hours → commute list (UiUx §3.1). Runs after hydration to avoid a mismatch.
  useEffect(() => {
    const hour = new Date().getHours();
    const phone = window.matchMedia("(max-width: 767px)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- depends on the browser clock/viewport
    if (hasCommute && phone && (hour < 10 || hour >= 18)) setTab("commute");
  }, [hasCommute]);

  // Cache today's in-app reading pages while online, so they open on the commute without a signal
  useEffect(() => {
    const urls = [...view.commute, ...view.desk].flatMap((s) => s.cards.map((c) => c.item.url ?? ""));
    precacheReading(urls);
  }, [view]);

  const onDone: Parameters<typeof ItemCard>[0]["onDone"] = (card, elapsedMinutes, clearTimer) =>
    setTarget({ card, elapsedMinutes, clearTimer });

  const renderSlot = (sections: ViewSection[]) =>
    sections.length === 0 ? (
      <p className="py-10 text-center font-pixel text-[10px] uppercase text-dim">No quests here. GG.</p>
    ) : (
      <div className="space-y-8">
        {sections.map((s) => (
          <SectionBlock key={s.key} section={s} onDone={onDone} warmup={view.warmup} />
        ))}
      </div>
    );

  const trigger =
    "h-10 flex-1 rounded-none border-2 border-transparent font-pixel text-[9px] uppercase text-dim data-active:border-black data-active:bg-coin data-active:text-ink dark:data-active:border-black dark:data-active:bg-coin dark:data-active:text-ink";

  return (
    <>
      {hasCommute ? (
        <Tabs value={tab} onValueChange={(v) => setTab(v as Slot)} className="gap-6">
          <TabsList className="pixel-box h-auto w-full gap-1 rounded-none bg-panel p-1 sm:w-auto">
            <TabsTrigger value="commute" className={trigger}>
              Commute · {formatMinutes(totalMinutes(view.commute))}
            </TabsTrigger>
            <TabsTrigger value="desk" className={trigger}>
              Desk · {formatMinutes(totalMinutes(view.desk))}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="commute">{renderSlot(view.commute)}</TabsContent>
          <TabsContent value="desk">{renderSlot(view.desk)}</TabsContent>
        </Tabs>
      ) : (
        renderSlot(view.desk)
      )}
      <LogSheet target={target} onClose={() => setTarget(null)} />
    </>
  );
}

function SectionBlock({
  section,
  onDone,
  warmup,
}: {
  section: ViewSection;
  onDone: Parameters<typeof ItemCard>[0]["onDone"];
  warmup: TodayView["warmup"];
}) {
  const done = section.cards.filter((c) => c.entry.done).length;
  const allClear = section.cards.length > 0 && done === section.cards.length;
  return (
    <section className="space-y-3">
      <header className="flex items-baseline justify-between gap-2">
        <PixelTitle as="h2" className={cn(allClear && "text-dsa")}>
          {allClear ? "★ " : "▸ "}
          {SECTION_NAME[section.key] ?? section.title}
        </PixelTitle>
        {/* A rest stop has no time to show */}
        {(section.cards.length > 0 || section.budget > 0) && (
          <HudLabel>
            {section.cards.length > 0 && `${done}/${section.cards.length} · `}
            {formatMinutes(section.block ? section.budget : sectionMinutes(section))}
          </HudLabel>
        )}
      </header>
      {section.block && (
        <div className="border-2 border-dashed border-edge p-3">
          <p className="text-lg text-foreground">{section.block.title}</p>
          {section.block.note && <p className="mt-1 text-sm text-dim">{section.block.note}</p>}
          {section.block.url?.startsWith("/") ? (
            <Link href={section.block.url} className={cn(buttonVariants(), PX_BTN.primary, "mt-3")}>
              ▶ Start
            </Link>
          ) : (
            section.block.url && (
              <a href={section.block.url} target="_blank" rel="noreferrer" className={cn(buttonVariants(), PX_BTN.secondary, "mt-3")}>
                <ExternalLinkIcon /> Open
              </a>
            )
          )}
        </div>
      )}
      {section.key === "warmup" &&
        (warmup.length ? (
          warmup.map((w) => (
            <div key={w.id} className="pixel-box flex items-center gap-3 bg-panel p-3">
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-tight text-foreground">{w.title}</p>
                <p className="text-sm text-dim">{[w.pattern, w.difficulty?.toLowerCase()].filter(Boolean).join(" · ")}</p>
              </div>
              {w.url && (
                <ItemLink href={w.url} className={cn(buttonVariants(), PX_BTN.secondary)}>
                  {isInApp(w.url) ? <BookOpenIcon /> : <ExternalLinkIcon />} {isInApp(w.url) ? "Read" : "Open"}
                </ItemLink>
              )}
            </div>
          ))
        ) : (
          <p className="text-sm text-dim">No clean solves logged yet. Skim your Journal notes instead.</p>
        ))}
      {section.cards.map((card) => (
        <ItemCard key={card.entry.id} card={card} onDone={onDone} />
      ))}
    </section>
  );
}

function sectionMinutes(s: ViewSection) {
  return s.cards.reduce((n, c) => n + c.entry.estMinutes, 0);
}

function totalMinutes(sections: ViewSection[]) {
  return sections.reduce((n, s) => n + (s.block ? (s.key === "free" ? s.budget : 0) : sectionMinutes(s)), 0);
}
