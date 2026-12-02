"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addItem } from "@/app/actions/backlog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TRACK_LABEL, type Track } from "@/lib/types";
import { HudLabel, PX_BTN, PX_TOGGLE } from "@/components/retro";

const DSA_MINUTES = { EASY: 20, MEDIUM: 35, HARD: 50 } as const;

export function AddItemSheet({ track, open, onOpenChange }: { track: Track; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="overflow-y-auto rounded-none border-2 border-black bg-panel">
        {open && <AddItemForm track={track} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  );
}

function AddItemForm({ track, onDone }: { track: Track; onDone: () => void }) {
  const isDsa = track === "DSA";
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [pattern, setPattern] = useState("");
  const [difficulty, setDifficulty] = useState<keyof typeof DSA_MINUTES>("MEDIUM");
  const [mode, setMode] = useState<"COMMUTE" | "DESK">(isDsa || track === "CAREER" ? "DESK" : "COMMUTE");
  const [minutes, setMinutes] = useState(String(isDsa ? 35 : 40));
  const [stretch, setStretch] = useState(false);
  const [next, setNext] = useState(false);
  const [pending, startTransition] = useTransition();

  // Pasting a LeetCode URL fills the title from the slug
  const onUrl = (value: string) => {
    setUrl(value);
    const slug = value.match(/leetcode\.com\/problems\/([\w-]+)/)?.[1];
    if (slug && !title) setTitle(slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "));
  };

  const submit = () =>
    startTransition(async () => {
      const res = await addItem({
        track,
        title,
        url: url.trim(),
        pattern: pattern.trim() || undefined,
        difficulty: isDsa ? difficulty : undefined,
        mode,
        estMinutes: Number(minutes) || 30,
        priority: stretch ? "STRETCH" : "CORE",
        next,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Added");
      onDone();
    });

  return (
    <>
      <SheetHeader>
        <HudLabel className="text-coin">New quest</HudLabel>
        <SheetTitle className="text-xl text-foreground">Add to {TRACK_LABEL[track]}</SheetTitle>
      </SheetHeader>
      <div className="space-y-4 px-4">
        <div className="space-y-2">
          <Label htmlFor="url">Link</Label>
          <Input className="rounded-none border-2 border-black bg-ink text-lg" id="url" value={url} onChange={(e) => onUrl(e.target.value)} placeholder={isDsa ? "https://leetcode.com/problems/…" : "https://…"} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input className="rounded-none border-2 border-black bg-ink text-lg" id="title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pattern">{isDsa ? "Pattern" : "Topic"}</Label>
          <Input className="rounded-none border-2 border-black bg-ink text-lg" id="pattern" value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder={isDsa ? "e.g. Sliding Window" : ""} />
        </div>
        {isDsa ? (
          <div className="space-y-2">
            <Label>Difficulty</Label>
            <ToggleGroup
              variant="outline"
              value={[difficulty]}
              onValueChange={(v) => {
                if (!v[0]) return;
                setDifficulty(v[0] as keyof typeof DSA_MINUTES);
                setMinutes(String(DSA_MINUTES[v[0] as keyof typeof DSA_MINUTES]));
              }}
              className="w-full"
            >
              {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                <ToggleGroupItem key={d} value={d} className={`flex-1 ${PX_TOGGLE}`}>
                  {d.charAt(0) + d.slice(1).toLowerCase()}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ) : (
          <div className="space-y-2">
            <Label>Type</Label>
            <ToggleGroup variant="outline" value={[mode]} onValueChange={(v) => v[0] && setMode(v[0] as "COMMUTE" | "DESK")} className="w-full">
              <ToggleGroupItem value="COMMUTE" className={`flex-1 ${PX_TOGGLE}`}>
                Learn (watch/read)
              </ToggleGroupItem>
              <ToggleGroupItem value="DESK" className={`flex-1 ${PX_TOGGLE}`}>
                Do (hands-on)
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="minutes">Estimated minutes</Label>
          <Input className="rounded-none border-2 border-black bg-ink text-lg" id="minutes" type="number" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
        <label className="flex items-center justify-between gap-3 text-base text-foreground">
          Do it next (top of backlog)
          <Switch checked={next} onCheckedChange={setNext} />
        </label>
        <label className="flex items-center justify-between gap-3 text-base text-foreground">
          Bonus (first to cut)
          <Switch checked={stretch} onCheckedChange={setStretch} />
        </label>
      </div>
      <SheetFooter>
        <Button onClick={submit} disabled={pending || title.trim().length < 2} className={`${PX_BTN.primary} h-11`}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </SheetFooter>
    </>
  );
}
