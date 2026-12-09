import { Suspense } from "react";
import { connection } from "next/server";
import { ListSkeleton, MissingDb } from "@/components/page-shell";
import { TodayHud } from "@/components/today/hud";
import { PipelineDue } from "@/components/today/pipeline-due";
import { TodayList } from "@/components/today/today-list";
import { todayIST } from "@/lib/dates";
import { getTodayView } from "@/lib/today";
import { requirePageScope } from "@/lib/identity";

export default function TodayPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10">
      <Suspense fallback={<TodaySkeleton />}>
        <Today />
      </Suspense>
    </main>
  );
}

async function Today() {
  // Today depends on the request-time clock and live DB state
  await connection();

  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope({ scheduler: true });

  const view = await getTodayView(db, todayIST());
  return (
    <>
      <TodayHud view={view} />
      <PipelineDue steps={view.pipeline} />
      <TodayList view={view} />
    </>
  );
}

function TodaySkeleton() {
  return <ListSkeleton rows={4} />;
}
