import { Suspense } from "react";
import { connection } from "next/server";
import { LibraryView } from "@/components/library/library-view";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { todayIST } from "@/lib/dates";
import { getLibrary } from "@/lib/library";

export default function LibraryPage() {
  return (
    <PageShell title="Library" subtitle="Every quest, in roadmap order">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <LibraryContent />
      </Suspense>
    </PageShell>
  );
}

async function LibraryContent() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  return <LibraryView library={await getLibrary(todayIST())} />;
}
