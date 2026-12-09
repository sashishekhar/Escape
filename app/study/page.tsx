import { Suspense } from "react";
import { connection } from "next/server";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { StudyView } from "@/components/study/study-view";
import { TRACKS, getStudy } from "@/lib/data";
import { todayIST } from "@/lib/dates";
import { requirePageScope } from "@/lib/identity";
import { planFromSetting } from "@/lib/plan";
import type { Track } from "@/lib/types";

/** Self-study: any track, any order, switch whenever you like. Separate from Today's plan. */
export default function StudyPage({ searchParams }: PageProps<"/study">) {
  return (
    <PageShell title="Study" subtitle="Free play · any track, any order">
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Study searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Study({ searchParams }: { searchParams: PageProps<"/study">["searchParams"] }) {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope();
  const raw = String((await searchParams).track ?? "").toUpperCase();
  // No track picked: the first one in the plan (DSA for self-study)
  const track: Track = TRACKS.includes(raw as Track) ? (raw as Track) : planFromSetting(await db.setting.findFirst()).tracks[0] ?? "DSA";
  const data = await getStudy(db, track, todayIST());
  // Keyed: switching tracks starts the view fresh (open sections, sheet)
  return <StudyView key={track} tabs={data.tabs} study={data.track} />;
}
