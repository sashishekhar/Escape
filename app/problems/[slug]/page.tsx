import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/back-button";
import { ListSkeleton, PageShell } from "@/components/page-shell";
import { HudLabel, PixelTag, PixelTitle } from "@/components/retro";
import { WRITEUPS, getWriteup } from "@/lib/problems";

// Problems written up in the app (lib/problems.ts): Premium ones to solve, study ones to read. Static, no database
export function generateStaticParams() {
  return WRITEUPS.map((w) => ({ slug: w.slug }));
}

export default function ProblemPage({ params }: PageProps<"/problems/[slug]">) {
  return (
    <PageShell>
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Problem params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Problem({ params }: { params: PageProps<"/problems/[slug]">["params"] }) {
  const w = getWriteup((await params).slug);
  if (!w) notFound();

  return (
    <article className="space-y-6">
      <BackButton />
      <header className="space-y-2">
        <HudLabel>{w.language === "js" ? `JavaScript exercise · ${w.minutes ?? 20} min` : `LeetCode ${w.number} · ${w.solution ? "Worked solution" : "Premium, written up here"}`}</HudLabel>
        <PixelTitle>{w.title}</PixelTitle>
        <div className="flex flex-wrap items-center gap-2">
          <PixelTag className="border-dsa text-dsa">{w.difficulty.toLowerCase()}</PixelTag>
          {w.pattern && <span className="text-sm text-dim">{w.pattern}</span>}
        </div>
      </header>

      <section className="space-y-3 text-lg leading-snug text-foreground">
        {w.statement.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </section>

      <section className="space-y-3">
        <PixelTitle as="h2">▸ Examples</PixelTitle>
        {w.examples.map((e, i) => (
          <div key={i} className="pixel-box space-y-1 bg-panel p-3 font-mono text-sm">
            <p>
              <span className="text-dim">Input: </span>
              {e.input}
            </p>
            <p>
              <span className="text-dim">Output: </span>
              {e.output}
            </p>
            {e.note && <p className="font-sans text-dim">{e.note}</p>}
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <PixelTitle as="h2">▸ {w.language === "js" ? "Requirements" : "Constraints"}</PixelTitle>
        <ul className="list-disc space-y-1 pl-5 text-sm text-dim">
          {w.constraints.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      {w.signature && (
        <section className="space-y-2">
          <PixelTitle as="h2">▸ C++</PixelTitle>
          <pre className="pixel-box overflow-x-auto bg-panel p-3 text-sm">{w.signature}</pre>
        </section>
      )}

      {w.solution && (
        // Closed by default: think about the approach for a couple of minutes before reading it
        <details className="group space-y-5">
          <summary className="pixel-btn inline-block cursor-pointer list-none [&::-webkit-details-marker]:hidden bg-coin px-3 py-2 font-pixel text-[10px] uppercase text-ink">
            <span className="group-open:hidden">▶ Show the solution</span>
            <span className="hidden group-open:inline">▼ Solution</span>
          </summary>

          <section className="mt-5 space-y-2">
            <PixelTitle as="h2">▸ Key idea</PixelTitle>
            <p className="text-lg leading-snug text-foreground">{w.idea}</p>
          </section>

          <section className="space-y-2">
            <PixelTitle as="h2">▸ Steps</PixelTitle>
            <ol className="list-decimal space-y-1 pl-5 text-base text-foreground/90">
              {w.approach?.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ol>
            {w.complexity && <p className="text-sm text-dim">{w.complexity}</p>}
          </section>

          <section className="space-y-2">
            <PixelTitle as="h2">▸ {w.language === "js" ? "JavaScript" : "C++"}</PixelTitle>
            <pre className="pixel-box overflow-x-auto bg-panel p-3 text-[13px] leading-snug">{w.solution}</pre>
          </section>

          {!!w.pitfalls?.length && (
            <section className="space-y-2">
              <PixelTitle as="h2">▸ Pitfalls &amp; follow-ups</PixelTitle>
              <ul className="list-disc space-y-1 pl-5 text-sm text-dim">
                {w.pitfalls.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          )}
        </details>
      )}

      {w.followUp && (
        <section className="space-y-2">
          <PixelTitle as="h2">▸ Follow-up</PixelTitle>
          {w.followUp.map((f) => (
            <p key={f} className="text-sm text-dim">
              {f}
            </p>
          ))}
        </section>
      )}

      <p className="text-sm text-dim">
        {w.language === "js"
          ? "Code it in your editor and run the examples before opening the solution. Log it on Today."
          : w.solution
          ? "Log it on Today with the key insight in one line. A flashcard brings it back in a week."
          : "Solve it in your own editor, test with the examples above, then come back to Today and log it."}
      </p>
    </article>
  );
}
