import { Suspense } from "react";
import { connection } from "next/server";
import { NotesBrowser } from "@/components/notes/notes-browser";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { getNotes } from "@/lib/data";

export default function NotesPage() {
  return (
    <PageShell title="Journal" subtitle="Your revision sheet">
      <Suspense fallback={<ListSkeleton />}>
        <Notes />
      </Suspense>
    </PageShell>
  );
}

async function Notes() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  return <NotesBrowser notes={await getNotes()} />;
}
