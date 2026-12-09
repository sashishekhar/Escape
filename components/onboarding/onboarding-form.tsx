"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { chooseScheduler, chooseSelfStudy, previewPlan, type PlanInput } from "@/app/actions/plan";
import { HudLabel, PX_BTN, PixelTitle } from "@/components/retro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ISODate } from "@/lib/dates";
import { PLAN_LIMITS } from "@/lib/plan";
import { fits, type PlanPreview } from "@/lib/plan-preview";
import type { TrackSummary } from "@/lib/plan-sync";
import { TRACK_STYLE } from "@/lib/track-style";
import type { Track } from "@/lib/types";
import { cn } from "@/lib/utils";

type Mode = "SCHEDULER" | "SELF_STUDY";
type Plan = { tracks: Track[]; days: number; startDate: ISODate; weekdayMinutes: number; sundayMinutes: number };

const TRACK_NAME: Record<Track, string> = {
  DSA: "DSA",
  HLD: "System design (HLD)",
  LLD: "Low-level design (LLD)",
  WEBDEV: "Web development",
  AI: "AI engineering",
  CAREER: "Career (resume, applying)",
};
const DAY_CHIPS = [30, 60, 90, 112];
const fmtDate = (d: ISODate) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const hours = (m: number) => Math.round((m / 60) * 10) / 10;

export function OnboardingForm({ today, current, initial, summaries }: { today: ISODate; current: Mode | null; initial: Plan; summaries: TrackSummary[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | null>(current);
  const [plan, setPlan] = useState<Plan>(initial);
  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const [previewing, startPreview] = useTransition();

  const input: PlanInput = plan;
  const set = (patch: Partial<Plan>) => setPlan((p) => ({ ...p, ...patch }));
  const toggleTrack = (t: Track) => set({ tracks: plan.tracks.includes(t) ? plan.tracks.filter((x) => x !== t) : [...plan.tracks, t] });

  // Re-check the fit shortly after the plan stops changing (it plays the whole program forward on the server)
  const key = JSON.stringify(plan);
  useEffect(() => {
    if (mode !== "SCHEDULER" || !plan.tracks.length) return;
    const t = setTimeout(
      () =>
        startPreview(async () => {
          const res = await previewPlan(JSON.parse(key));
          if (res.success) {
            setPreview(res.data ?? null);
            setPreviewError(null);
          } else setPreviewError(res.error);
        }),
      500
    );
    return () => clearTimeout(t);
  }, [key, mode, plan.tracks.length]);

  const save = () =>
    startSave(async () => {
      const res = mode === "SELF_STUDY" ? await chooseSelfStudy() : await chooseScheduler(input);
      if (!res.success) return void toast.error(res.error);
      toast.success(mode === "SELF_STUDY" ? "Self-study it is" : "Plan saved");
      router.push(mode === "SELF_STUDY" ? "/study" : "/");
    });

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-2">
        <Choice
          active={mode === "SCHEDULER"}
          onClick={() => setMode("SCHEDULER")}
          title="Auto-planned"
          body="Tell us what to cover and how much time you have. Every day opens with today's list already decided. You can still study anything on your own in Study."
        />
        <Choice
          active={mode === "SELF_STUDY"}
          onClick={() => setMode("SELF_STUDY")}
          title="Self-study"
          body="Pick a track and work through its syllabus in any order, switching whenever you like. No daily plan."
        />
      </div>

      {mode === "SCHEDULER" && (
        <>
          <section className="space-y-3">
            <PixelTitle as="h2">▸ What should the plan cover?</PixelTitle>
            <div className="grid gap-2 sm:grid-cols-2">
              {summaries.map((s) => {
                const on = plan.tracks.includes(s.track);
                return (
                  <button
                    key={s.track}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleTrack(s.track)}
                    className={cn("pixel-btn relative space-y-1 bg-panel-2 px-3 pt-3 pb-2 text-left text-dim", on && "bg-panel text-foreground ring-2 ring-coin")}
                  >
                    <span className={cn("absolute inset-x-0 top-0 h-1", TRACK_STYLE[s.track].bar)} aria-hidden />
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn("font-pixel text-[10px] uppercase", TRACK_STYLE[s.track].text)}>{TRACK_NAME[s.track]}</span>
                      <span className="font-pixel text-[10px]">{on ? "✓" : ""}</span>
                    </span>
                    <span className="block text-sm">
                      ~{hours(s.openMinutes)} h of core work · {s.openCore} items{s.done ? ` · ${s.done} done` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <PixelTitle as="h2">▸ How long do you have?</PixelTitle>
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-2">
                <HudLabel>Days</HudLabel>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={PLAN_LIMITS.days.min}
                  max={PLAN_LIMITS.days.max}
                  value={plan.days}
                  onChange={(e) => set({ days: Number(e.target.value) || PLAN_LIMITS.days.min })}
                  className="h-10 w-28 rounded-none border-2 border-black bg-ink text-lg"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {DAY_CHIPS.map((d) => (
                  <Button key={d} type="button" onClick={() => set({ days: d })} className={cn(PX_BTN.secondary, plan.days === d && "text-coin")}>
                    {d === 112 ? "16 wk" : `${d} d`}
                  </Button>
                ))}
              </div>
              <label className="space-y-2">
                <HudLabel>Starting</HudLabel>
                <Input type="date" value={plan.startDate} onChange={(e) => e.target.value && set({ startDate: e.target.value })} className="h-10 rounded-none border-2 border-black bg-ink text-lg" />
              </label>
            </div>
          </section>

          <section className="space-y-3">
            <PixelTitle as="h2">▸ Hours a day</PixelTitle>
            <div className="flex flex-wrap gap-4">
              <HoursField label="Mon–Sat" minutes={plan.weekdayMinutes} min={PLAN_LIMITS.weekdayMinutes.min} max={PLAN_LIMITS.weekdayMinutes.max} onChange={(m) => set({ weekdayMinutes: m })} />
              <HoursField label="Sunday (0 = rest)" minutes={plan.sundayMinutes} min={PLAN_LIMITS.sundayMinutes.min} max={PLAN_LIMITS.sundayMinutes.max} onChange={(m) => set({ sundayMinutes: m })} />
            </div>
          </section>

          <section className="pixel-box space-y-1 bg-panel p-3" aria-live="polite">
            <HudLabel className={previewing ? "animate-blink" : undefined}>{previewing ? "Planning…" : "Your plan"}</HudLabel>
            {previewError ? (
              <p className="text-base text-rematch">{previewError}</p>
            ) : preview ? (
              <PreviewText p={preview} />
            ) : (
              <p className="text-base text-dim">Pick at least one track.</p>
            )}
          </section>
        </>
      )}

      {mode && (
        <Button onClick={save} disabled={saving || (mode === "SCHEDULER" && !plan.tracks.length)} className={cn(PX_BTN.primary, "h-11")}>
          {saving ? "Saving…" : mode === "SELF_STUDY" ? "▶ Start studying" : current === "SCHEDULER" ? "▶ Save plan" : "▶ Start my plan"}
        </Button>
      )}
      <p className="text-sm text-dim">
        Your progress is kept whichever you choose: anything you finish counts in both Study and the plan. Today is {fmtDate(today)}.
      </p>
    </div>
  );
}

function Choice({ active, onClick, title, body }: { active: boolean; onClick: () => void; title: string; body: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn("pixel-btn space-y-2 bg-panel-2 p-4 text-left", active && "bg-panel ring-2 ring-coin")}>
      <span className={cn("block font-pixel text-[11px] uppercase", active ? "text-coin" : "text-foreground")}>{active ? "▸ " : ""}{title}</span>
      <span className="block text-base leading-snug text-dim">{body}</span>
    </button>
  );
}

function HoursField({ label, minutes, min, max, onChange }: { label: string; minutes: number; min: number; max: number; onChange: (m: number) => void }) {
  return (
    <label className="space-y-2">
      <HudLabel>{label}</HudLabel>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          inputMode="decimal"
          step={0.5}
          min={min / 60}
          max={max / 60}
          value={hours(minutes)}
          onChange={(e) => onChange(Math.min(max, Math.max(min, Math.round((Number(e.target.value) || 0) * 60))))}
          className="h-10 w-24 rounded-none border-2 border-black bg-ink text-lg"
        />
        <span className="text-base text-dim">h</span>
      </div>
    </label>
  );
}

function PreviewText({ p }: { p: PlanPreview }) {
  if (!p.coreItems) return <p className="text-base text-dim">Every core item in these tracks is already done.</p>;
  if (fits(p)) {
    return (
      <p className="text-base text-foreground">
        All {p.coreItems} core items (~{hours(p.coreMinutes)} h) fit: the last one is planned for {fmtDate(p.lastCoreDay!)}, before your end date {fmtDate(p.endDate)}. Spare days go to bonus items and reviews.
      </p>
    );
  }
  const missing = p.coreItems - p.corePlanned;
  return (
    <p className="text-base text-rematch">
      {p.corePlanned} of {p.coreItems} core items fit before {fmtDate(p.endDate)}; {missing} would be left. Add days or hours, or drop a track. You can also start anyway and cut later from Stats.
    </p>
  );
}
