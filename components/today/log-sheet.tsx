"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Card } from "@/lib/today";
import type { Result } from "@/lib/types";
import { HudLabel, PX_BTN, PX_TOGGLE } from "@/components/retro";
import { submitLog } from "@/components/sync/outbox";
import { reviewLabel } from "./item-card";

export interface LogTarget {
  card: Card;
  elapsedMinutes: number | null;
  clearTimer: () => void;
  /** Logged from the Study section: its note and flashcards stay in Study */
  source?: "PLAN" | "STUDY";
}

const RESULT_LABELS: Record<string, [string, string, string]> = {
  solve: ["Clean", "Hinted", "Failed"],
  learn: ["Understood", "Partly", "Lost"],
  task: ["Done well", "Done, rough", "Struggled"],
};

function resultLabels(card: Card) {
  if (card.review) return card.review.mode === "DESK" ? RESULT_LABELS.solve : RESULT_LABELS.learn;
  if (["PROBLEM", "IMPLEMENT", "RECALL", "EXERCISE"].includes(card.item.kind)) return RESULT_LABELS.solve;
  if (["WATCH", "CONCEPT", "MOCK_WATCH", "STUDY", "CHEATSHEET", "READ", "REVISE", "PAPER"].includes(card.item.kind)) return RESULT_LABELS.learn;
  return RESULT_LABELS.task;
}

const NOTE_PROMPT: Record<string, string> = {
  DSA: "Pattern → key insight → time/space → edge case",
  HLD: "Requirements → core components → bottleneck → tradeoffs",
  LLD: "Entities → pattern(s) used → GitHub link",
  WEBDEV: "5-line summary, or a STAR story for walkthroughs",
  AI: "Key idea → when you'd use it → one tradeoff or failure mode (builds: repo link)",
  CAREER: "What you did, what's next",
};

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

export function LogSheet({ target, onClose }: { target: LogTarget | null; onClose: () => void }) {
  const desktop = useIsDesktop();
  return (
    <Sheet open={!!target} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side={desktop ? "right" : "bottom"} className="max-h-[90dvh] overflow-y-auto rounded-none border-2 border-black bg-panel">
        {/* Keyed so each opened card starts with fresh form state */}
        {target && <LogForm key={target.card.entry.id} target={target} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function LogForm({ target, onClose }: { target: LogTarget; onClose: () => void }) {
  const { card } = target;
  const isFlashcard = card.review?.mode === "COMMUTE";
  const [result, setResult] = useState<Result>("CLEAN");
  const [confidence, setConfidence] = useState(3);
  const [minutes, setMinutes] = useState(String(target.elapsedMinutes ?? card.entry.estMinutes));
  const [note, setNote] = useState(card.review ? (card.item.lastNote ?? "") : "");
  const [revealed, setRevealed] = useState(!isFlashcard);
  const [pending, startTransition] = useTransition();
  const labels = resultLabels(card);

  const submit = () =>
    startTransition(async () => {
      const res = await submitLog({
        ...(card.review ? { reviewId: card.review.id } : { itemId: card.item.id }),
        result,
        confidence,
        minutes: Math.max(1, Math.round(Number(minutes) || card.entry.estMinutes)),
        note,
        ...(target.source === "STUDY" && !card.review && { source: "STUDY" as const }),
      });
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      target.clearTimer();
      if (res.status === "queued") toast.info("Quest cleared!", { description: res.message });
      else
        toast.success("Quest cleared!", {
          description: res.nextDueOn
            ? `Back as a rematch on ${new Date(`${res.nextDueOn}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}`
            : undefined,
        });
      onClose();
    });

  return (
    <>
      <SheetHeader>
        <HudLabel className="text-coin">{target.source === "STUDY" ? "Study report" : "Quest report"}</HudLabel>
        <SheetTitle className="pr-6 text-xl leading-tight text-foreground">{card.item.title}</SheetTitle>
        <SheetDescription className="text-dim">{reviewLabel(card) ?? card.item.pattern ?? card.item.track}</SheetDescription>
      </SheetHeader>

      <div className="space-y-5 px-4">
        {isFlashcard && (
          <div className="border-2 border-rematch bg-rematch/10 p-3 text-sm">
            <p className="text-foreground">Say the pattern and approach out loud first, then check your note.</p>
            {revealed ? (
              <p className="mt-2 whitespace-pre-wrap text-dim">{card.item.lastNote || "No note saved for this item."}</p>
            ) : (
              <Button className={`${PX_BTN.secondary} mt-3`} onClick={() => setRevealed(true)}>
                Reveal note
              </Button>
            )}
          </div>
        )}

        <div className="space-y-2">
          <HudLabel>Result</HudLabel>
          <ToggleGroup
            variant="outline"
            value={[result]}
            onValueChange={(v) => v[0] && setResult(v[0] as Result)}
            className="w-full"
          >
            {(["CLEAN", "HINTED", "FAILED"] as const).map((r, i) => (
              <ToggleGroupItem key={r} value={r} className={`flex-1 ${PX_TOGGLE}`}>
                {labels[i]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="space-y-2">
          <HudLabel>Confidence</HudLabel>
          <ToggleGroup
            variant="outline"
            value={[String(confidence)]}
            onValueChange={(v) => v[0] && setConfidence(Number(v[0]))}
            className="w-full"
          >
            {[1, 2, 3, 4, 5].map((c) => (
              <ToggleGroupItem key={c} value={String(c)} className={`flex-1 ${PX_TOGGLE}`}>
                {c}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="space-y-2">
          <Label htmlFor="minutes"><HudLabel>Minutes</HudLabel></Label>
          <Input className="rounded-none border-2 border-black bg-ink text-lg" id="minutes" type="number" inputMode="numeric" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="note"><HudLabel>Takeaway</HudLabel></Label>
          <Textarea
            className="rounded-none border-2 border-black bg-ink text-lg"
            id="note"
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={NOTE_PROMPT[card.item.track]}
          />
        </div>
      </div>

      <SheetFooter>
        <Button onClick={submit} disabled={pending} className={`${PX_BTN.primary} h-11`}>
          {pending ? "Saving…" : "Save & clear"}
        </Button>
      </SheetFooter>
    </>
  );
}
