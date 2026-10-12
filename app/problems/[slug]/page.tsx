import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/back-button";
import { ListSkeleton, PageShell } from "@/components/page-shell";
import { HudLabel, PixelTag, PixelTitle } from "@/components/retro";
import { WRITEUPS, getWriteup } from "@/lib/problems";

// LeetCode Premium problems written up in the app (lib/problems.ts): static, no database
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
        <HudLabel>LeetCode {w.number} · Premium, written up here</HudLabel>
        <PixelTitle>{w.title}</PixelTitle>
        <PixelTag className="border-dsa text-dsa">{w.difficulty.toLowerCase()}</PixelTag>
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
        <PixelTitle as="h2">▸ Constraints</PixelTitle>
        <ul className="list-disc space-y-1 pl-5 text-sm text-dim">
          {w.constraints.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <PixelTitle as="h2">▸ C++</PixelTitle>
        <pre className="pixel-box overflow-x-auto bg-panel p-3 text-sm">{w.signature}</pre>
      </section>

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

      <p className="text-sm text-dim">Solve it in your own editor, test with the examples above, then come back to Today and log it.</p>
    </article>
  );
}
