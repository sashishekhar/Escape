import { Suspense } from "react";
import { connection } from "next/server";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { PipelineBoard } from "@/components/pipeline/pipeline-board";
import { HudLabel } from "@/components/retro";
import { getPipeline } from "@/lib/data";
import { todayIST } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { requirePageScope } from "@/lib/identity";

export default function PipelinePage() {
  return (
    <PageShell title="Jobs" subtitle="Applications · next steps">
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Pipeline />
      </Suspense>
    </PageShell>
  );
}

async function Pipeline() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope();
  const { applications, counts } = await getPipeline(db, todayIST());
  const tiles: [string, string, boolean][] = [
    ["This week", `${counts.thisWeek}/${counts.weeklyTarget}`, counts.thisWeek >= counts.weeklyTarget],
    ["Total", `${counts.total}/${counts.totalTarget}`, counts.total >= counts.totalTarget],
  ];

  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3">
        {tiles.map(([label, value, met]) => (
          <div key={label} className="pixel-box space-y-2 bg-panel p-3">
            <dt>
              <HudLabel>{label}</HudLabel>
            </dt>
            <dd className={cn("font-pixel text-[15px]", met ? "text-dsa" : "text-coin")}>{value}</dd>
          </div>
        ))}
      </dl>
      <PipelineBoard applications={applications} />
    </div>
  );
}
