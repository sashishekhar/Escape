import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/back-button";
import { ListSkeleton, PageShell } from "@/components/page-shell";
import { HudLabel, PixelTag, PixelTitle } from "@/components/retro";
import { AI_GUIDES, GUIDES, getGuide, guidePath, walkthroughProject, type GuideCode, type GuideSection } from "@/lib/guides";

// WebDev cheat sheets and project walkthroughs (lib/guides.ts): static, no database
export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export default function GuidePage({ params }: PageProps<"/learn/[slug]">) {
  return (
    <PageShell>
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <GuideView params={params} />
      </Suspense>
    </PageShell>
  );
}

const anchor = (i: number) => `s${i + 1}`;

async function GuideView({ params }: { params: PageProps<"/learn/[slug]">["params"] }) {
  const g = getGuide((await params).slug);
  if (!g) notFound();
  // Walkthroughs come in parts: link the previous and next ones
  const parts = g.kind === "WALKTHROUGH" ? GUIDES.filter((x) => walkthroughProject(x.slug) === walkthroughProject(g.slug)) : [];
  const at = parts.findIndex((x) => x.slug === g.slug);

  return (
    <article className="space-y-6">
      <BackButton />
      <header className="space-y-2">
        <HudLabel>
          {g.kind === "CHEATSHEET"
            ? `${AI_GUIDES.includes(g) ? "AI engineering guide" : "Cheat sheet"} · ${g.minutes} min`
            : g.kind === "REFRESHER"
              ? `DSA revision · ${g.deskMinutes ?? g.minutes} min at the desk`
              : `Code walkthrough · part ${at + 1} of ${parts.length} · ${g.minutes} min`}
        </HudLabel>
        <PixelTitle>{g.title}</PixelTitle>
        <p className="text-lg leading-snug text-foreground">{g.intro}</p>
      </header>

      {g.sections.length > 3 && (
        <nav className="pixel-box space-y-1 bg-panel p-3 text-sm">
          {g.sections.map((s, i) => (
            <a key={i} href={`#${anchor(i)}`} className="block text-dim hover:text-foreground">
              {i + 1}. {s.heading}
            </a>
          ))}
        </nav>
      )}

      {g.sections.map((s, i) => (
        <Section key={i} id={anchor(i)} section={s} />
      ))}

      {parts.length > 1 && (
        <nav className="flex flex-wrap justify-between gap-3 text-sm">
          {at > 0 ? (
            <Link href={guidePath(parts[at - 1].slug)} className="text-dim underline-offset-4 hover:underline">
              ◀ {parts[at - 1].title}
            </Link>
          ) : (
            <span />
          )}
          {at < parts.length - 1 && (
            <Link href={guidePath(parts[at + 1].slug)} className="text-dim underline-offset-4 hover:underline">
              {parts[at + 1].title} ▶
            </Link>
          )}
        </nav>
      )}

      <p className="text-sm text-dim">
        {g.kind === "REFRESHER"
          ? "Re-type each template from memory and compile it before you compare. Log it on Today: this pattern's problems unlock once it's done, and flashcards bring it back in a week, three weeks and six weeks."
          : "Log it on Today with what you couldn't answer. Flashcards bring it back in a week, three weeks and six weeks."}
      </p>
    </article>
  );
}

function Section({ id, section }: { id: string; section: GuideSection }) {
  return (
    <section id={id} className="scroll-mt-4 space-y-3">
      <PixelTitle as="h2">▸ {section.heading}</PixelTitle>
      {section.paragraphs?.map((p, i) => (
        <p key={i} className="text-base leading-snug text-foreground/90">
          {p}
        </p>
      ))}
      {!!section.bullets?.length && (
        <ul className="list-disc space-y-1.5 pl-5 text-base leading-snug text-foreground/90">
          {section.bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      )}
      {section.code?.map((c, i) => (
        <CodeBlock key={i} code={c} />
      ))}
      {!!section.qa?.length && (
        <div className="space-y-2">
          <p className="text-sm text-dim">Answer out loud first, then tap to check.</p>
          {section.qa.map((qa, i) => (
            <details key={i} className="group pixel-box bg-panel p-3">
              <summary className="flex cursor-pointer list-none gap-2 text-base leading-snug text-foreground [&::-webkit-details-marker]:hidden">
                <span className="font-pixel text-[10px] leading-6 text-coin">Q{i + 1}</span>
                <span className="flex-1">{qa.q}</span>
                <span className="text-dim group-open:hidden">▶</span>
                <span className="hidden text-dim group-open:inline">▼</span>
              </summary>
              <div className="mt-3 space-y-2 border-l-2 border-edge pl-3">
                {qa.a.map((p, j) => (
                  <p key={j} className="text-base leading-snug text-foreground/90">
                    {p}
                  </p>
                ))}
                {qa.code && <CodeBlock code={qa.code} />}
              </div>
            </details>
          ))}
        </div>
      )}
      {!!section.links?.length && (
        <ul className="space-y-2">
          {section.links.map((l) => (
            <li key={l.url} className="text-base leading-snug">
              <a href={l.url} target="_blank" rel="noreferrer" className="text-hld underline-offset-4 hover:underline">
                {l.title}
              </a>
              {l.by && <span className="text-dim"> · {l.by}</span>}
              {l.note && <span className="block text-sm text-dim">{l.note}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CodeBlock({ code }: { code: GuideCode }) {
  return (
    <figure className="space-y-1">
      <div className="flex items-center gap-2">
        <PixelTag className="border-edge text-dim">{code.lang}</PixelTag>
        {code.caption && <figcaption className="text-sm text-dim">{code.caption}</figcaption>}
      </div>
      <pre className="pixel-box overflow-x-auto bg-panel p-3 text-[13px] leading-snug">{code.text}</pre>
    </figure>
  );
}
