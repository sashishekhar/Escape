import { Suspense } from "react";
import { connection } from "next/server";
import { LibraryView } from "@/components/library/library-view";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { todayIST } from "@/lib/dates";
import { getLibrary } from "@/lib/library";
import { requirePageScope } from "@/lib/identity";

export default function LibraryPage() {
  return (
    <PageShell title="Library" subtitle="Every quest, by vertical">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <LibraryContent />
      </Suspense>
    </PageShell>
  );
}

async function LibraryContent() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope({ scheduler: true });
  return <LibraryView library={await getLibrary(db, todayIST())} />;
}
