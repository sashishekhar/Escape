import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BacklogList } from "@/components/backlog/backlog-list";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { TRACKS, getBacklog } from "@/lib/data";
import { planFromSetting } from "@/lib/plan";
import { TRACK_LABEL, type Track } from "@/lib/types";
import { cn } from "@/lib/utils";
import { requirePageScope } from "@/lib/identity";

export function generateStaticParams() {
  return TRACKS.map((track) => ({ track }));
}

export default function TrackPage({ params }: PageProps<"/tracks/[track]">) {
  return (
    <PageShell title="Backlog" subtitle="Quest order · top is served next">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Backlog params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Backlog({ params }: { params: PageProps<"/tracks/[track]">["params"] }) {
  const raw = (await params).track.toUpperCase();
  if (!TRACKS.includes(raw as Track)) notFound();
  const track = raw as Track;
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope({ scheduler: true });
  const [items, setting] = await Promise.all([getBacklog(db, track), db.setting.findFirst()]);
  // The tracks in this user's plan (plus this one, if it was opened directly)
  const shown = TRACKS.filter((t) => t === track || planFromSetting(setting).tracks.includes(t));

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-2">
        {shown.map((t) => (
          <Link
            key={t}
            href={`/tracks/${t}`}
            className={cn(
              "pixel-btn bg-panel-2 px-3 py-2 font-pixel text-[9px] uppercase text-dim hover:text-foreground",
              t === track && "bg-coin text-ink hover:text-ink"
            )}
          >
            {TRACK_LABEL[t]}
          </Link>
        ))}
      </nav>
      {track === "DSA" && (
        <p className="text-sm text-dim">
          Once you&apos;ve logged solves, Quests serves weak patterns first (see Stats). This order still decides which
          problem comes next within a pattern, and Move to top always wins.
        </p>
      )}
      <BacklogList key={track} track={track} items={items} />
    </div>
  );
}
