"use client";

import { useEffect, useState, useTransition } from "react";
import { BookOpenIcon, ExternalLinkIcon } from "lucide-react";
import { toast } from "sonner";
import { logMock, startMock } from "@/app/actions/mock";
import { HudLabel, PX_BTN, PX_TOGGLE, PixelTag, PixelTitle } from "@/components/retro";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { MOCK_SPEC, type MockCandidate, type MockKind } from "@/lib/mock";
import type { Result } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ItemLink, isInApp } from "@/components/item-link";
import { storageKey } from "@/lib/storage-key";

// Per identity (lib/storage-key.ts), read at call time
const KEY = () => storageKey("escape:mock:v1");

interface Running {
  kind: MockKind;
  startedAt: number;
  problems: MockCandidate[];
  stage: "running" | "logging";
  /** Minutes on the clock when you pressed Finish */
  elapsed?: number;
}

function load(): Running | null {
  try {
    return JSON.parse(localStorage.getItem(KEY()) ?? "null");
  } catch {
    return null;
  }
}

function save(r: Running | null) {
  try {
    if (r) localStorage.setItem(KEY(), JSON.stringify(r));
    else localStorage.removeItem(KEY());
  } catch {}
}

const clock = (ms: number) => {
  const s = Math.floor(Math.abs(ms) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Interview conditions: a solved problem you haven't seen for 2 weeks, title and pattern hidden, a clock. */
export function MockRunner() {
  const [mock, setMock] = useState<Running | null>(null);
  const [pending, startTransition] = useTransition();

  // Survives reloads and app switches mid-mock
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore from localStorage after hydration
    setMock(load());
  }, []);

  const update = (next: Running | null) => {
    save(next);
    setMock(next);
  };

  const start = (kind: MockKind) =>
    startTransition(async () => {
      const res = await startMock(kind);
      if (!res.success) return void toast.error(res.error);
      update({ kind, startedAt: Date.now(), problems: res.data!, stage: "running" });
    });

  if (!mock) {
    return (
      <div className="space-y-4">
        <p className="text-base text-dim">
          A random problem you solved more than 2 weeks ago. Title and pattern stay hidden until you finish: read it cold, talk
          through your approach out loud, code it in C++.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(MOCK_SPEC) as MockKind[]).map((k) => (
            <Button key={k} disabled={pending} onClick={() => start(k)} className={cn(k === "set" ? PX_BTN.primary : PX_BTN.secondary, "h-14")}>
              ▶ {k === "set" ? "Timed set" : "Single"} · {MOCK_SPEC[k].label}
            </Button>
          ))}
        </div>
      </div>
    );
  }

  if (mock.stage === "running") return <Clock mock={mock} onFinish={(elapsed) => update({ ...mock, stage: "logging", elapsed })} onAbandon={() => update(null)} />;
  return <LogMock mock={mock} onDone={() => update(null)} />;
}

function Clock({ mock, onFinish, onAbandon }: { mock: Running; onFinish: (elapsed: number) => void; onAbandon: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const spec = MOCK_SPEC[mock.kind];
  const left = mock.startedAt + spec.minutes * 60_000 - now;
  const over = left < 0;

  return (
    <div className="space-y-5">
      <div className={cn("pixel-box space-y-1 bg-panel p-5 text-center", over && "border-rematch")}>
        <HudLabel>{over ? "Time! Finish your thought, then stop" : `${spec.label} · time left`}</HudLabel>
        <p className={cn("font-pixel text-[36px] tabular-nums", over ? "text-rematch" : "text-coin")}>
          {over && "+"}
          {clock(left)}
        </p>
      </div>
      {mock.problems.map((p, i) => (
        <div key={p.id} className="pixel-box flex items-center gap-3 bg-panel p-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-lg text-foreground">Problem {i + 1}</p>
            <PixelTag className="border-dsa text-dsa">{p.difficulty?.toLowerCase() ?? "?"}</PixelTag>
          </div>
          {p.url && (
            <ItemLink href={p.url} className={cn(buttonVariants(), PX_BTN.secondary)}>
              {isInApp(p.url) ? <BookOpenIcon /> : <ExternalLinkIcon />} {isInApp(p.url) ? "Read" : "Open"}
            </ItemLink>
          )}
        </div>
      ))}
      <p className="text-sm text-dim">Clarify → brute force → optimise → code → test with an edge case. Say each step out loud.</p>
      <div className="flex gap-2">
        <Button onClick={() => onFinish(Math.max(1, Math.round((Date.now() - mock.startedAt) / 60_000)))} className={cn(PX_BTN.primary, "h-11")}>
          Finish
        </Button>
        <Button variant="ghost" className={PX_BTN.ghost} onClick={() => confirm("Abandon this mock? Nothing is logged.") && onAbandon()}>
          Abandon
        </Button>
      </div>
    </div>
  );
}

interface Entry {
  result: Result;
  confidence: number;
  minutes: string;
  note: string;
}

function LogMock({ mock, onDone }: { mock: Running; onDone: () => void }) {
  const each = String(Math.max(1, Math.round((mock.elapsed ?? MOCK_SPEC[mock.kind].minutes) / mock.problems.length)));
  const [entries, setEntries] = useState<Entry[]>(() => mock.problems.map(() => ({ result: "CLEAN", confidence: 3, minutes: each, note: "" })));
  const [pending, startTransition] = useTransition();
  const set = (i: number, patch: Partial<Entry>) => setEntries((es) => es.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  const submit = () =>
    startTransition(async () => {
      for (const [i, p] of mock.problems.entries()) {
        const e = entries[i];
        const res = await logMock({ itemId: p.id, result: e.result, confidence: e.confidence, minutes: Math.max(1, Number(e.minutes) || 1), note: e.note });
        if (!res.success) return void toast.error(res.error);
      }
      const clean = entries.filter((e) => e.result === "CLEAN").length;
      toast.success(`Mock logged: ${clean}/${entries.length} clean${clean < entries.length ? ". Misses come back as rematches" : ""}`);
      onDone();
    });

  return (
    <div className="space-y-6">
      <HudLabel className="text-coin">Mock report · {mock.elapsed} min on the clock</HudLabel>
      {mock.problems.map((p, i) => (
        <div key={p.id} className="pixel-box space-y-4 bg-panel p-4">
          <div className="space-y-1">
            <PixelTitle as="h2">{p.title}</PixelTitle>
            <p className="text-sm text-dim">{[p.pattern, p.difficulty?.toLowerCase()].filter(Boolean).join(" · ")}</p>
          </div>
          <ToggleGroup variant="outline" value={[entries[i].result]} onValueChange={(v) => v[0] && set(i, { result: v[0] as Result })} className="w-full">
            {(["CLEAN", "HINTED", "FAILED"] as const).map((r) => (
              <ToggleGroupItem key={r} value={r} className={cn("flex-1", PX_TOGGLE)}>
                {r === "CLEAN" ? "Clean" : r === "HINTED" ? "Hinted" : "Failed"}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="space-y-2">
            <HudLabel>Confidence</HudLabel>
            <ToggleGroup variant="outline" value={[String(entries[i].confidence)]} onValueChange={(v) => v[0] && set(i, { confidence: Number(v[0]) })} className="w-full">
              {[1, 2, 3, 4, 5].map((c) => (
                <ToggleGroupItem key={c} value={String(c)} className={cn("flex-1", PX_TOGGLE)}>
                  {c}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="flex items-center gap-3">
            <HudLabel>Minutes</HudLabel>
            <Input type="number" inputMode="numeric" min={1} value={entries[i].minutes} onChange={(e) => set(i, { minutes: e.target.value })} className="h-9 w-24 rounded-none border-2 border-black bg-ink text-lg" />
          </div>
          <Textarea
            rows={2}
            value={entries[i].note}
            onChange={(e) => set(i, { note: e.target.value })}
            placeholder="Where you got stuck, what to say faster next time"
            className="rounded-none border-2 border-black bg-ink text-base"
          />
        </div>
      ))}
      <Button disabled={pending} onClick={submit} className={cn(PX_BTN.primary, "h-11")}>
        {pending ? "Saving…" : "Save mock"}
      </Button>
    </div>
  );
}
