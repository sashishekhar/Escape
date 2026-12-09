import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PrintButton } from "@/components/notes/print-button";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { PixelTitle } from "@/components/retro";
import { getRevisionSheet } from "@/lib/data";
import { RESULT_STYLE } from "@/lib/track-style";
import { TRACK_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";
import { requirePageScope } from "@/lib/identity";

export default function RevisionSheetPage() {
  return (
    <PageShell title="Revision sheet" subtitle="Misses first · print for the commute">
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Sheet />
      </Suspense>
    </PageShell>
  );
}

async function Sheet() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope({ scheduler: true });
  const tracks = await getRevisionSheet(db);

  return (
    <div className="print-sheet space-y-8">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <PrintButton />
        <Link href="/notes" className="text-sm text-dim underline-offset-4 hover:underline">
          ◀ Back to Journal
        </Link>
      </div>
      {tracks.length === 0 && <p className="text-sm text-dim">Nothing logged yet. The sheet fills in as you clear quests.</p>}
      {tracks.map((t) => (
        <section key={t.track} className="space-y-4">
          <PixelTitle as="h2">
            ▸ {TRACK_LABEL[t.track]} · {t.weak} to revisit
          </PixelTitle>
          {t.patterns.map((p) => (
            <div key={p.pattern} className="space-y-2 break-inside-avoid">
              <h3 className="border-b-2 border-edge pb-1 text-lg text-foreground">{p.pattern}</h3>
              <ul className="space-y-2">
                {p.items.map((i) => (
                  <li key={i.id} className="break-inside-avoid">
                    <div className="flex items-baseline gap-2">
                      <span className={cn("shrink-0 border px-1 font-pixel text-[8px] uppercase", RESULT_STYLE[i.result])}>{i.result.toLowerCase()}</span>
                      <span className="text-base text-foreground">{i.title}</span>
                    </div>
                    {i.note && <p className="whitespace-pre-wrap pl-4 text-sm leading-snug text-dim">{i.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
