import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { PixelTitle } from "@/components/retro";
import { FlashcardDeck } from "@/components/review/flashcard-deck";
import { getReviewDeck } from "@/lib/data";
import { todayIST } from "@/lib/dates";
import { requirePageScope } from "@/lib/identity";

export default function ReviewPage() {
  return (
    <PageShell title="Cards" subtitle="Training · due today">
      <Suspense fallback={<ListSkeleton rows={1} />}>
        <Review />
      </Suspense>
    </PageShell>
  );
}

async function Review() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope({ scheduler: true });
  const today = todayIST();
  const { flashcards, deskDue, upcoming } = await getReviewDeck(db, today);

  return (
    <div className="space-y-8">
      <FlashcardDeck cards={flashcards} />

      {deskDue > 0 && (
        <p className="text-sm text-dim">
          {deskDue} rematch{deskDue > 1 ? "es are" : " is"} (timed re-solve) due as well. They&apos;re in{" "}
          <Link href="/" className="text-coin underline-offset-4 hover:underline">
            Quests
          </Link>
          .
        </p>
      )}

      {upcoming.length > 0 && (
        <section className="space-y-2">
          <PixelTitle as="h2">▸ Next 7 days</PixelTitle>
          <ul className="flex flex-wrap gap-2 text-sm text-dim">
            {upcoming.map((u) => (
              <li key={u.date} className="border-2 border-edge bg-panel px-2 py-1 tabular-nums">
                {new Date(`${u.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" })} ·{" "}
                {u.count}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
