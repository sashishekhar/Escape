import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { ForgetDemo, StartDemoButton } from "@/components/demo/demo-controls";

/** Where an expired, ended or unknown demo session lands. Says nothing about why beyond that. */
export default function DemoEndedPage({ searchParams }: PageProps<"/demo/ended">) {
  return (
    <PageShell>
      <div className="mx-auto max-w-md space-y-6 pt-12 text-center sm:pt-20">
        <h1 className="font-pixel text-[16px] leading-snug text-coin">Demo over</h1>
        <Suspense fallback={<p className="text-lg">This demo session has ended.</p>}>
          <Message searchParams={searchParams} />
        </Suspense>
        <div className="pixel-box bg-panel p-5">
          <StartDemoButton label="▶ Start a new demo" />
        </div>
        <ForgetDemo />
      </div>
    </PageShell>
  );
}

async function Message({ searchParams }: { searchParams: PageProps<"/demo/ended">["searchParams"] }) {
  const ended = (await searchParams).ended === "1";
  return (
    <p className="text-lg leading-snug">
      {ended
        ? "You ended the demo. Its workspace has been deleted."
        : "This demo session has ended or expired. Its workspace is no longer accessible and is deleted by a cleanup job."}
    </p>
  );
}
