import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { CutButton } from "@/components/progress/cut-button";
import { NewCycleButton } from "@/components/progress/new-cycle-button";
import { CircleUserRoundIcon, DownloadIcon, LibraryBigIcon } from "lucide-react";
import { HudLabel, PX_BTN, PixelBar, PixelTitle } from "@/components/retro";
import { buttonVariants } from "@/components/ui/button";
import { getProgress, type PatternStat, type TrackProgress } from "@/lib/data";
import { todayIST } from "@/lib/dates";
import { MIN_ACTIVE_DAYS } from "@/lib/projection";
import { TRACK_STYLE, formatMinutes } from "@/lib/track-style";
import { TRACK_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";
import { requirePageScope } from "@/lib/identity";

export default function ProgressPage() {
  return (
    <PageShell title="Stats" subtitle="Projected against the program's last day">
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <ProgressView />
      </Suspense>
    </PageShell>
  );
}

const fmtDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

async function ProgressView() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db, kind } = await requirePageScope({ scheduler: true });
  const today = todayIST();
  const { tracks, patterns, totals, calibration, endDate, mocks } = await getProgress(db, today);

  return (
    <div className="space-y-10">
      {/* The phone's tab bar has no room for these */}
      <nav className="flex flex-wrap gap-2 md:hidden">
        <Link href="/library" className={cn(buttonVariants(), PX_BTN.secondary)}>
          <LibraryBigIcon /> Library
        </Link>
        {kind === "user" && (
          <Link href="/account" className={cn(buttonVariants(), PX_BTN.secondary)}>
            <CircleUserRoundIcon /> Account
          </Link>
        )}
      </nav>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Time played", formatMinutes(totals.minutes)],
          ["Days active", String(totals.activeDays)],
          ["Quests", String(totals.attempts - totals.reviewsDone - mocks.count)],
          ["Rematches", String(totals.reviewsDone)],
        ].map(([label, value]) => (
          <div key={label} className="pixel-box space-y-2 bg-panel p-3">
            <dt>
              <HudLabel>{label}</HudLabel>
            </dt>
            <dd className="font-pixel text-[15px] text-coin">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-3">
        <PixelTitle as="h2">▸ Tracks</PixelTitle>
        {calibration.length > 0 && (
          <p className="text-sm text-dim">
            Estimates matched to your last 2 weeks:{" "}
            {calibration
              .map(({ key, factor }) => {
                const [track, kind] = key.split(":");
                return `${TRACK_LABEL[track as keyof typeof TRACK_LABEL] ?? track} ${kind.toLowerCase()} ×${factor}`;
              })
              .join(" · ")}
          </p>
        )}
        {tracks.map((t) => (
          <TrackRow key={t.track} t={t} endDate={endDate} />
        ))}
      </section>

      <PatternTable patterns={patterns} />

      <section className="space-y-3">
        <PixelTitle as="h2">▸ Mock interviews</PixelTitle>
        <p className="text-sm text-dim">
          {mocks.count === 0
            ? "None yet. Week 7 puts one on Mon, Wed and Fri; try one whenever you want a reality check."
            : `${mocks.count} done · ${Math.round((mocks.cleanRate ?? 0) * 100)}% clean · median ${mocks.medianMinutes} min per problem`}
        </p>
        <Link href="/mock" className={cn(buttonVariants(), PX_BTN.secondary)}>
          ▶ Start a mock
        </Link>
      </section>

      {today > endDate && (
        <section className="space-y-2">
          <PixelTitle as="h2">▸ Bonus stage</PixelTitle>
          <p className="text-sm text-dim">
            The program ended {fmtDate(endDate)}. Quests now runs the keep-warm plan: due reviews, two DSA problems
            (weakest first), 30 min of system design and your pipeline. Want the full plan again?
          </p>
          <NewCycleButton />
        </section>
      )}

      {/* Backups are an account's own off-site copy; a demo has nothing worth keeping */}
      {kind === "user" && (
      <section className="space-y-2">
        <PixelTitle as="h2">▸ Save file</PixelTitle>
        <p className="text-sm text-dim">
          Everything you&apos;ve logged, as one JSON file. A copy is also emailed every Sunday with the morning brief.
        </p>
        {/* A plain link (not next/link): it's a file download, not a page */}
        <a href="/api/export" download className={cn(buttonVariants(), PX_BTN.secondary)}>
          <DownloadIcon /> Download backup
        </a>
      </section>
      )}
    </div>
  );
}

function TrackRow({ t, endDate }: { t: TrackProgress; endDate: string }) {
  const p = t.projection;
  const status =
    p.status === "DONE"
      ? "★ All core quests cleared"
      : p.status === "NOT_ENOUGH_DATA"
        ? `Projection after ${MIN_ACTIVE_DAYS} days of logs`
        : p.status === "ON_TRACK"
          ? `On track · finishes ~${fmtDate(p.finishOn!)}`
          : `~${p.daysLate} days past ${fmtDate(endDate)} at ${Math.round(p.pace)} min/day`;

  return (
    <div className="pixel-box space-y-2.5 bg-panel p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className={cn("font-pixel text-[11px] uppercase", TRACK_STYLE[t.track].text)}>{TRACK_LABEL[t.track]}</span>
        <HudLabel>
          {t.coreDone}/{t.coreTotal}
          {t.stretchOpen > 0 && ` · +${t.stretchOpen} bonus`}
          {t.skipped > 0 && ` · ${t.skipped} cut`}
        </HudLabel>
      </div>
      <PixelBar value={t.coreTotal ? t.coreDone / t.coreTotal : 0} fill={TRACK_STYLE[t.track].fill} label={`${TRACK_LABEL[t.track]} progress`} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Amber, never red: being behind is information, not an alarm (UiUx §1) */}
        <p className={cn("text-base", p.status === "BEHIND" ? "text-rematch" : "text-dim")}>{status}</p>
        {p.status === "BEHIND" && p.suggestedCut > 0 && <CutButton track={t.track} count={p.suggestedCut} />}
      </div>
    </div>
  );
}

function PatternTable({ patterns }: { patterns: PatternStat[] }) {
  const sorted = [...patterns].sort((a, b) => (a.strength ?? 2) - (b.strength ?? 2) || a.pattern.localeCompare(b.pattern));
  return (
    <section className="space-y-3">
      <PixelTitle as="h2">▸ DSA skills · weakest first</PixelTitle>
      <p className="text-sm text-dim">
        Skill = your last 5 solves per pattern: clean/hinted/failed, speed against E 15 · M 25 · H 40 min, and confidence. Each
        morning Quests serves weak patterns (under 50%) first and twice as often. Move to top in the Backlog still wins.
      </p>
      <div className="pixel-box overflow-hidden bg-panel">
        <table className="w-full text-base">
          <thead className="border-b-2 border-black bg-panel-2 text-left">
            <tr>
              <th className="px-3 py-2.5"><HudLabel>Pattern</HudLabel></th>
              <th className="px-3 py-2.5 text-right"><HudLabel>Done</HudLabel></th>
              <th className="px-3 py-2.5"><HudLabel>Skill</HudLabel></th>
              <th className="hidden px-3 py-2.5 text-right sm:table-cell"><HudLabel>Avg</HudLabel></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((s) => (
              <tr key={s.pattern} className="border-t-2 border-ink">
                <td className="px-3 py-2 text-foreground">{s.pattern}</td>
                <td className="px-3 py-2 text-right tabular-nums text-dim">
                  {s.done}/{s.total}
                </td>
                <td className="w-28 px-3 py-2 sm:w-40">
                  {s.strength === null ? (
                    <span className="text-dim">–</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <PixelBar
                        value={s.strength}
                        segments={5}
                        fill={s.strength < 0.5 ? "bg-rematch" : s.strength >= 0.8 ? "bg-dsa" : "bg-coin"}
                        className="flex-1"
                      />
                      <span className="w-10 text-right tabular-nums text-dim">{Math.round(s.strength * 100)}%</span>
                    </div>
                  )}
                </td>
                <td className="hidden px-3 py-2 text-right tabular-nums text-dim sm:table-cell">{s.avgMinutes === null ? "–" : `${s.avgMinutes}m`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
