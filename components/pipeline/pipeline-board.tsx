"use client";

import { useState, useTransition } from "react";
import { ExternalLinkIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { addApplication, deleteApplication, updateApplication } from "@/app/actions/pipeline";
import { HudLabel, PX_BTN, PixelTag, PixelTitle } from "@/components/retro";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action";
import { STAGES, STAGE_LABEL, isActive, nextStage, type Application, type Stage } from "@/lib/pipeline";
import { cn } from "@/lib/utils";

const FIELD = "rounded-none border-2 border-black bg-ink text-lg";
const SELECT = "h-9 rounded-none border-2 border-black bg-ink px-2 text-base text-foreground";

const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

async function report(p: Promise<ActionResult>, ok?: string) {
  const res = await p;
  if (!res.success) toast.error(res.error);
  else if (ok) toast.success(ok);
  return res.success;
}

export function PipelineBoard({ applications }: { applications: Application[] }) {
  const active = applications.filter((a) => isActive(a.stage));
  const closed = applications.filter((a) => !isActive(a.stage));
  return (
    <div className="space-y-6">
      <AddApplication />
      <section className="space-y-3">
        <PixelTitle as="h2">▸ Active · {active.length}</PixelTitle>
        {active.length === 0 ? (
          <p className="text-sm text-dim">Nothing in flight yet. Applications start Sun 1 Nov: 5+ a week.</p>
        ) : (
          active.map((a) => <ApplicationCard key={a.id} app={a} />)
        )}
      </section>
      {closed.length > 0 && (
        <details className="space-y-3">
          <summary className="cursor-pointer font-pixel text-[10px] uppercase text-dim">▸ Closed · {closed.length}</summary>
          <div className="mt-3 space-y-3">
            {closed.map((a) => (
              <ApplicationCard key={a.id} app={a} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function AddApplication() {
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [url, setUrl] = useState("");
  const [nextStepOn, setNextStepOn] = useState("");
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)} className={cn(PX_BTN.primary, "h-11 w-full sm:w-auto")}>
        <PlusIcon /> Add application
      </Button>
    );
  }

  const submit = () =>
    startTransition(async () => {
      const ok = await report(addApplication({ company, role, url: url.trim(), nextStepOn }), "Application added");
      if (!ok) return;
      setCompany("");
      setRole("");
      setUrl("");
      setNextStepOn("");
      setOpen(false);
    });

  return (
    <form
      className="pixel-box space-y-3 bg-panel p-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <HudLabel className="text-coin">New application</HudLabel>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="company">Company</Label>
          <Input id="company" className={FIELD} value={company} onChange={(e) => setCompany(e.target.value)} autoFocus required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="role">Role</Label>
          <Input id="role" className={FIELD} value={role} onChange={(e) => setRole(e.target.value)} placeholder="SDE 2, Frontend…" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="link">Posting link</Label>
          <Input id="link" className={FIELD} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" inputMode="url" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="next">Next step (optional)</Label>
          <Input id="next" type="date" className={FIELD} value={nextStepOn} onChange={(e) => setNextStepOn(e.target.value)} />
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className={PX_BTN.primary}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} className={PX_BTN.ghost}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ApplicationCard({ app }: { app: Application }) {
  const [pending, startTransition] = useTransition();
  const [notes, setNotes] = useState(app.notes ?? "");
  const update = (data: { stage?: Stage; nextStepOn?: string; notes?: string }, ok?: string) =>
    startTransition(async () => {
      await report(updateApplication({ id: app.id, ...data }), ok);
    });
  const next = nextStage(app.stage);
  const closed = !isActive(app.stage);

  return (
    <div className={cn("pixel-box space-y-3 bg-panel p-3", closed && "bg-ink opacity-75", pending && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-1.5">
        <PixelTag className={cn(app.stage === "OFFER" ? "border-dsa text-dsa" : closed ? "border-edge text-dim" : "border-career text-career")}>
          {STAGE_LABEL[app.stage]}
        </PixelTag>
        <HudLabel className="ml-auto">Applied {fmt(app.appliedOn)}</HudLabel>
      </div>
      <p className="text-lg leading-tight text-foreground">{app.title}</p>

      <div className="flex flex-wrap items-end gap-2">
        {app.url && (
          <a href={app.url} target="_blank" rel="noreferrer" className={cn(buttonVariants(), PX_BTN.secondary)}>
            <ExternalLinkIcon /> Open
          </a>
        )}
        {next && (
          <Button disabled={pending} onClick={() => update({ stage: next }, `Moved to ${STAGE_LABEL[next]}`)} className={PX_BTN.primary}>
            ▶ {STAGE_LABEL[next]}
          </Button>
        )}
        <select
          aria-label="Stage"
          className={SELECT}
          value={app.stage}
          disabled={pending}
          onChange={(e) => update({ stage: e.target.value as Stage })}
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABEL[s]}
            </option>
          ))}
        </select>
      </div>

      {!closed && (
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor={`next-${app.id}`}>
            <HudLabel>Next step</HudLabel>
          </Label>
          <Input
            id={`next-${app.id}`}
            type="date"
            className={cn(FIELD, "h-9 w-auto text-base")}
            defaultValue={app.nextStepOn ?? ""}
            onChange={(e) => update({ nextStepOn: e.target.value })}
          />
        </div>
      )}

      <Textarea
        aria-label="Notes"
        className={cn(FIELD, "min-h-0 text-base")}
        rows={2}
        value={notes}
        placeholder="Recruiter, rounds, topics asked, salary range…"
        onChange={(e) => setNotes(e.target.value)}
        onBlur={() => notes !== (app.notes ?? "") && update({ notes }, "Notes saved")}
      />

      <div className="flex justify-end">
        <Button
          variant="ghost"
          disabled={pending}
          className={PX_BTN.ghost}
          onClick={() => {
            if (confirm(`Delete ${app.title}? Use Rejected or No reply instead to keep the history.`)) {
              startTransition(async () => void (await report(deleteApplication(app.id), "Deleted")));
            }
          }}
        >
          <Trash2Icon /> Delete
        </Button>
      </div>
    </div>
  );
}
