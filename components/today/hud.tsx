import { HudLabel, PixelBar, PixelTitle } from "@/components/retro";
import { PHASE_LABEL } from "@/lib/program";
import type { TodayView } from "@/lib/today";
import { formatMinutes } from "@/lib/track-style";
import { DAY_MODE_LABEL } from "@/lib/day-mode";
import { DayModePicker } from "./day-mode-picker";

/** Game-style heads-up display: world/level, date, and how much of today's run is cleared. */
export function TodayHud({ view }: { view: TodayView }) {
  const cards = [...view.commute, ...view.desk].flatMap((s) => s.cards);
  const cleared = cards.filter((c) => c.entry.done);
  const total = cards.reduce((n, c) => n + c.entry.estMinutes, 0);
  const done = cleared.reduce((n, c) => n + c.entry.estMinutes, 0);
  const level = ((view.day - 1) % 7) + 1;
  const dateLabel = new Date(`${view.date}T00:00:00Z`)
    .toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .toUpperCase();

  return (
    <header className="pixel-box mb-6 space-y-3 bg-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <HudLabel className="text-coin">
            {view.phase === "KEEP_WARM"
              ? `Bonus stage · ${PHASE_LABEL[view.phase]}`
              : view.day >= 1
                ? `World ${view.week}-${level} · ${PHASE_LABEL[view.phase]}`
                : `Starts in ${1 - view.day} day${view.day === 0 ? "" : "s"} · Preview`}
          </HudLabel>
          <PixelTitle>{dateLabel}</PixelTitle>
        </div>
      </div>
      {cards.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <HudLabel>
              Cleared {cleared.length}/{cards.length}
              {view.dayMode !== "NORMAL" && ` · ${DAY_MODE_LABEL[view.dayMode]} day`}
            </HudLabel>
            <HudLabel>
              {formatMinutes(done)} / {formatMinutes(total)}
            </HudLabel>
          </div>
          <PixelBar value={total ? done / total : 0} fill="bg-dsa" label="Today's progress" />
        </div>
      )}
      <DayModePicker mode={view.dayMode} />
    </header>
  );
}
