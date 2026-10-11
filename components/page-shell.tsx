import { HudLabel, PixelTitle } from "./retro";

export function PageShell({ title, subtitle, children }: { title?: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10">
      {title && (
        <header className="mb-6 space-y-2">
          {subtitle && <HudLabel>{subtitle}</HudLabel>}
          <PixelTitle>{title}</PixelTitle>
        </header>
      )}
      {children}
    </main>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy>
      <HudLabel className="animate-blink">Loading…</HudLabel>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="pixel-box h-20 bg-panel" />
      ))}
    </div>
  );
}

export function MissingDb() {
  return (
    <p className="text-sm text-dim">
      Set <code className="text-foreground">DATABASE_URL</code> in <code className="text-foreground">.env</code>, then run{" "}
      <code className="text-foreground">npx prisma db push && npx prisma db seed</code>.
    </p>
  );
}
