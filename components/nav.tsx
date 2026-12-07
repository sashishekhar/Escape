"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BriefcaseIcon, CalendarCheckIcon, ChartNoAxesColumnIcon, LayersIcon, LibraryBigIcon, NotebookPenIcon } from "lucide-react";
import { SyncBadge } from "@/components/sync/outbox-sync";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Quests", icon: CalendarCheckIcon, match: (p: string) => p === "/" },
  { href: "/review", label: "Cards", icon: LayersIcon, match: (p: string) => p.startsWith("/review") },
  { href: "/notes", label: "Journal", icon: NotebookPenIcon, match: (p: string) => p.startsWith("/notes") },
  { href: "/library", label: "Library", icon: LibraryBigIcon, match: (p: string) => p.startsWith("/library") || p.startsWith("/tracks") },
  { href: "/pipeline", label: "Jobs", icon: BriefcaseIcon, match: (p: string) => p.startsWith("/pipeline") },
  { href: "/progress", label: "Stats", icon: ChartNoAxesColumnIcon, match: (p: string) => p.startsWith("/progress") },
];

/** Top bar on desktop, bottom tab bar on mobile (UiUx §4). */
export function Nav() {
  return <NavBar pathname={usePathname()} />;
}

/**
 * The same bar with no tab highlighted. Shown while the pathname isn't known yet: the layout wraps
 * Nav in <Suspense> because /tracks/[track] can't resolve usePathname() during prerendering.
 */
export function NavFallback() {
  return <NavBar pathname="" />;
}

function NavBar({ pathname }: { pathname: string }) {
  if (pathname === "/login" || pathname.startsWith("/demo")) return null;
  return (
    <>
      <nav className="sticky top-0 z-40 hidden border-b-2 border-black bg-panel md:block">
        <div className="mx-auto flex max-w-3xl items-center gap-1 px-4 py-2">
          <Link href="/" className="mr-5 font-pixel text-[12px] text-coin">
            ESCAPE<span className="animate-blink">_</span>
          </Link>
          {LINKS.map(({ href, label, match }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "px-2.5 py-2 font-pixel text-[9px] uppercase text-dim hover:text-foreground",
                match(pathname) && "text-coin"
              )}
            >
              {match(pathname) && "▸ "}
              {label}
            </Link>
          ))}
          <SyncBadge className="ml-auto border-rematch text-rematch" />
        </div>
      </nav>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-black bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="flex justify-end px-2 pt-1 empty:hidden">
          <SyncBadge />
        </div>
        <div className="grid grid-cols-6">
          {LINKS.map(({ href, label, icon: Icon, match }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center gap-1.5 py-2.5 font-pixel text-[7px] uppercase text-dim",
                match(pathname) && "bg-panel-2 text-coin"
              )}
            >
              <Icon className="size-5" strokeWidth={2.5} />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
