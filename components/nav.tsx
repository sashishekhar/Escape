"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheckIcon, BriefcaseIcon, CalendarCheckIcon, ChartNoAxesColumnIcon, CircleUserRoundIcon, LayersIcon, LibraryBigIcon, NotebookPenIcon } from "lucide-react";
import { SyncBadge } from "@/components/sync/outbox-sync";
import { cn } from "@/lib/utils";

type NavLink = { href: string; label: string; icon: typeof CalendarCheckIcon; match: (p: string) => boolean; desktopOnly?: boolean };

const QUESTS: NavLink = { href: "/", label: "Quests", icon: CalendarCheckIcon, match: (p) => p === "/" };
const STUDY: NavLink = { href: "/study", label: "Study", icon: BookOpenCheckIcon, match: (p) => p.startsWith("/study") };
const CARDS: NavLink = { href: "/review", label: "Cards", icon: LayersIcon, match: (p) => p.startsWith("/review") };
const JOURNAL: NavLink = { href: "/notes", label: "Journal", icon: NotebookPenIcon, match: (p) => p.startsWith("/notes") };
// Desktop only; on a phone the Library opens from Stats and Backlog
const LIBRARY: NavLink = { href: "/library", label: "Library", icon: LibraryBigIcon, match: (p) => p.startsWith("/library") || p.startsWith("/tracks"), desktopOnly: true };
const JOBS: NavLink = { href: "/pipeline", label: "Jobs", icon: BriefcaseIcon, match: (p) => p.startsWith("/pipeline") };
const STATS: NavLink = { href: "/progress", label: "Stats", icon: ChartNoAxesColumnIcon, match: (p) => p.startsWith("/progress") };
const ACCOUNT: NavLink = { href: "/account", label: "Account", icon: CircleUserRoundIcon, match: (p) => p.startsWith("/account") };

export type NavMode = "SCHEDULER" | "SELF_STUDY" | null;

/** Auto-planned accounts (and demos) get the whole game; self-study accounts get Study, Jobs and Account. */
function linksFor(mode: NavMode): NavLink[] {
  if (mode === "SELF_STUDY") return [STUDY, JOBS, ACCOUNT];
  return [QUESTS, STUDY, CARDS, JOURNAL, LIBRARY, JOBS, STATS];
}

/** Top bar on desktop, bottom tab bar on mobile (UiUx §4). */
export function Nav({ mode, account }: { mode: NavMode; account: boolean }) {
  return <NavBar pathname={usePathname()} mode={mode} account={account} />;
}

/**
 * The bar with no tab highlighted, shown until the study mode and pathname are known (the layout wraps
 * Nav in <Suspense>: it reads the session, and /tracks/[track] can't resolve usePathname() while prerendering).
 */
export function NavFallback() {
  return <NavBar pathname="" mode={null} account={false} />;
}

const BARE = ["/login", "/signup", "/onboarding"];

function NavBar({ pathname, mode, account }: { pathname: string; mode: NavMode; account: boolean }) {
  if (BARE.includes(pathname) || pathname.startsWith("/demo")) return null;
  const links = linksFor(mode);
  const desktop = links.filter((l) => l !== ACCOUNT);
  const mobile = links.filter((l) => !l.desktopOnly);
  return (
    <>
      <nav className="sticky top-0 z-40 hidden border-b-2 border-black bg-panel md:block">
        <div className="mx-auto flex max-w-3xl items-center gap-1 px-4 py-2">
          <Link href="/" className="mr-5 font-pixel text-[12px] text-coin">
            ESCAPE<span className="animate-blink">_</span>
          </Link>
          {desktop.map(({ href, label, match }) => (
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
          {account && (
            <Link href="/account" aria-label="Account" className={cn("ml-2 p-2 text-dim hover:text-foreground", ACCOUNT.match(pathname) && "text-coin")}>
              <CircleUserRoundIcon className="size-4" strokeWidth={2.5} />
            </Link>
          )}
        </div>
      </nav>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-black bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="flex justify-end px-2 pt-1 empty:hidden">
          <SyncBadge />
        </div>
        <div className={cn("grid", mobile.length === 3 ? "grid-cols-3" : "grid-cols-6")}>
          {mobile.map(({ href, label, icon: Icon, match }) => (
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
