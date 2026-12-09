import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DownloadIcon, LogOutIcon } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { AccountPanel } from "@/components/account/account-panel";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { HudLabel, PX_BTN, PixelTitle } from "@/components/retro";
import { Button, buttonVariants } from "@/components/ui/button";
import { accountSessionCount, requirePageScope } from "@/lib/identity";
import { cn } from "@/lib/utils";

export default function AccountPage() {
  return (
    <PageShell title="Account" subtitle="Player settings">
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Account />
      </Suspense>
    </PageShell>
  );
}

const MODE_LABEL = { SCHEDULER: "Auto-planned program, plus Study", SELF_STUDY: "Self-study" } as const;

async function Account() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const scope = await requirePageScope({ onboarding: true });
  const setting = await scope.db.setting.findFirst({ select: { studyMode: true, emailBrief: true } });

  if (scope.kind !== "user" || !scope.account) {
    return <p className="text-base text-dim">This is a temporary demo, so there&apos;s no account to manage. Create your own from the login screen.</p>;
  }
  const sessions = await accountSessionCount(scope);

  return (
    <div className="space-y-10">
      <section className="pixel-box space-y-2 bg-panel p-4">
        <HudLabel>Signed in as</HudLabel>
        <p className="text-lg text-foreground">{scope.account.name ? `${scope.account.name} · ${scope.account.email}` : scope.account.email}</p>
        <form action={logout}>
          <Button type="submit" className={cn(PX_BTN.secondary, "mt-2")}>
            <LogOutIcon /> Log out
          </Button>
        </form>
      </section>

      <section className="space-y-2">
        <PixelTitle as="h2">▸ How you study</PixelTitle>
        <p className="text-base text-dim">{setting?.studyMode ? MODE_LABEL[setting.studyMode] : "Not chosen yet"}</p>
        <Link href="/onboarding" className={cn(buttonVariants(), PX_BTN.secondary)}>
          Change study plan
        </Link>
      </section>

      <section className="space-y-2">
        <PixelTitle as="h2">▸ Save file</PixelTitle>
        <p className="text-sm text-dim">Everything you&apos;ve logged, as one JSON file.</p>
        {/* A plain link (not next/link): it's a file download, not a page */}
        <a href="/api/export" download className={cn(buttonVariants(), PX_BTN.secondary)}>
          <DownloadIcon /> Download backup
        </a>
      </section>

      <AccountPanel emailBrief={!!setting?.emailBrief} canBrief={setting?.studyMode === "SCHEDULER"} otherSessions={Math.max(0, sessions - 1)} />
    </div>
  );
}
