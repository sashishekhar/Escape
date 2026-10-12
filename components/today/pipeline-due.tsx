import Link from "next/link";
import { ExternalLinkIcon } from "lucide-react";
import { HudLabel, PX_BTN, PixelTag, PixelTitle } from "@/components/retro";
import { buttonVariants } from "@/components/ui/button";
import { STAGE_LABEL, type DueStep } from "@/lib/pipeline";
import { cn } from "@/lib/utils";

/** Interview steps due today/tomorrow sit above the study lists: a missed OA costs more than any problem. */
export function PipelineDue({ steps }: { steps: DueStep[] }) {
  if (!steps.length) return null;
  return (
    <section className="mb-6 space-y-3">
      <PixelTitle as="h2">▸ Interview pipeline</PixelTitle>
      {steps.map(({ application: a, label, past }) => (
        <div key={a.id} className={cn("pixel-box flex overflow-hidden bg-panel", past && "border-rematch")}>
          <span className={cn("w-1.5 shrink-0", past ? "bg-rematch" : "bg-career")} aria-hidden />
          <div className="min-w-0 flex-1 space-y-2 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <PixelTag className="border-career text-career">{STAGE_LABEL[a.stage]}</PixelTag>
              <HudLabel className={cn("ml-auto", past ? "text-rematch" : "text-coin")}>{label}</HudLabel>
            </div>
            <p className="text-lg leading-tight text-foreground">{a.title}</p>
            {a.notes && <p className="line-clamp-2 text-sm text-dim">{a.notes}</p>}
            <div className="flex flex-wrap gap-2">
              {a.url && (
                <a href={a.url} target="_blank" rel="noreferrer" className={cn(buttonVariants(), PX_BTN.secondary)}>
                  <ExternalLinkIcon /> Open
                </a>
              )}
              <Link href="/pipeline" className={cn(buttonVariants(), PX_BTN.secondary)}>
                Update
              </Link>
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}
