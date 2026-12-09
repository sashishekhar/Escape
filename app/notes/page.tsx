import { Suspense } from "react";
import Link from "next/link";
import { PrinterIcon } from "lucide-react";
import { connection } from "next/server";
import { NotesBrowser } from "@/components/notes/notes-browser";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { PX_BTN } from "@/components/retro";
import { buttonVariants } from "@/components/ui/button";
import { getNotes } from "@/lib/data";
import { cn } from "@/lib/utils";
import { requirePageScope } from "@/lib/identity";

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
  const { db } = await requirePageScope({ scheduler: true });
  return (
    <div className="space-y-5">
      <Link href="/notes/sheet" className={cn(buttonVariants(), PX_BTN.secondary)}>
        <PrinterIcon /> Revision sheet
      </Link>
      <NotesBrowser notes={await getNotes(db)} />
    </div>
  );
}
