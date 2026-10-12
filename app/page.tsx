import { Suspense } from "react";
import { connection } from "next/server";
import { ListSkeleton, MissingDb } from "@/components/page-shell";
import { TodayHud } from "@/components/today/hud";
import { PipelineDue } from "@/components/today/pipeline-due";
import { TodayTabs } from "@/components/today/today-tabs";
import { todayIST } from "@/lib/dates";
import { getTodayView } from "@/lib/today";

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

  const view = await getTodayView(todayIST());
  return (
    <>
      <TodayHud view={view} />
      <PipelineDue steps={view.pipeline} />
      <TodayTabs view={view} />
    </>
  );
}

function TodaySkeleton() {
  return <ListSkeleton rows={4} />;
}
