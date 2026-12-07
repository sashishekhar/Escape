import { DEMO } from "@/lib/demo/config";
import { getScope, isDenied } from "@/lib/identity";
import { DemoBar } from "./demo-controls";

/** Shown above every page while in a demo (app/layout.tsx). Renders nothing for the owner. */
export async function DemoBanner() {
  const scope = await getScope();
  if (isDenied(scope) || scope.kind !== "demo" || !scope.demo) return null;
  return <DemoBar expiresAt={scope.demo.expiresAt.toISOString()} idleMinutes={Math.round(DEMO.idleMs / 60_000)} />;
}
