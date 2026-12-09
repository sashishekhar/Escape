import { Suspense } from "react";
import { connection } from "next/server";
import { ListSkeleton, MissingDb, PageShell } from "@/components/page-shell";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";
import { todayIST } from "@/lib/dates";
import { requirePageScope } from "@/lib/identity";
import { ALL_TRACKS, planFromSetting } from "@/lib/plan";
import { getPlanItems, summarizeTracks } from "@/lib/plan-sync";

/** After signup (and from Account): how do you want to study? */
export default function OnboardingPage() {
  return (
    <PageShell title="How do you want to study?" subtitle="Choose your path · change it any time">
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Onboarding />
      </Suspense>
    </PageShell>
  );
}

async function Onboarding() {
  await connection();
  if (!process.env.DATABASE_URL) return <MissingDb />;
  const { db } = await requirePageScope({ onboarding: true });
  const [setting, items] = await Promise.all([db.setting.findFirst(), getPlanItems(db)]);
  const plan = planFromSetting(setting);
  const today = todayIST();
  const firstTime = !setting?.studyMode;

  return (
    <OnboardingForm
      today={today}
      current={setting?.studyMode ?? null}
      // A new account starts from today with a lighter default day; an existing plan is shown as it is
      initial={
        firstTime
          ? { tracks: ["DSA", "HLD"], days: 112, startDate: today, weekdayMinutes: 180, sundayMinutes: 360 }
          : { tracks: plan.tracks, days: plan.days, startDate: plan.startDate, weekdayMinutes: plan.weekdayMinutes, sundayMinutes: plan.sundayMinutes }
      }
      summaries={summarizeTracks(items, ALL_TRACKS)}
    />
  );
}
