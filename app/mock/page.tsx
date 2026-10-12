import { MockRunner } from "@/components/mock/mock-runner";
import { PageShell } from "@/components/page-shell";

export default function MockPage() {
  return (
    <PageShell title="Mock interview" subtitle="Boss rush · interview conditions">
      <MockRunner />
    </PageShell>
  );
}
