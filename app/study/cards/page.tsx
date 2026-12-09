import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { PixelTitle } from "@/components/retro";
import { FlashcardDeck } from "@/components/review/flashcard-deck";
import { getReviewDeck } from "@/lib/data";
import { todayIST } from "@/lib/dates";
import { requirePageScope } from "@/lib/identity";

/** Study's own flashcards: from items finished in Study, never mixed with the plan's Cards. */
export default function StudyCardsPage() {
  return (
    <PageShell title="Study cards" subtitle="Training · due today">
      <Suspense fallback={<ListSkeleton rows={1} />}>
        <Cards />
      </Suspense>
    </PageShell>
  );
}

async function Cards() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope();
  const { flashcards, upcoming } = await getReviewDeck(db, todayIST(), "STUDY");

  return (
    <div className="space-y-8">
      <Link href="/study" className="text-sm text-dim underline-offset-4 hover:underline">
        ◀ Back to Study
      </Link>
      <FlashcardDeck cards={flashcards} />
      {upcoming.length > 0 && (
        <section className="space-y-2">
          <PixelTitle as="h2">▸ Next 7 days</PixelTitle>
          <ul className="flex flex-wrap gap-2 text-sm text-dim">
            {upcoming.map((u) => (
              <li key={u.date} className="border-2 border-edge bg-panel px-2 py-1 tabular-nums">
                {new Date(`${u.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" })} · {u.count}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
