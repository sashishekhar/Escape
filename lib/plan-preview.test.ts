import { describe, expect, it } from "vitest";
import { fromDbDate } from "./dates";
import type { PlanConfig } from "./plan";
import { fits, previewPlan } from "./plan-preview";
import type { QueueItem } from "./queue";
import { buildWorkspaceItems } from "./starter";

let n = 0;
const items: QueueItem[] = buildWorkspaceItems("ws", "2026-12-10", 16, () => `i${++n}`).map((i) => ({
  id: i.id!,
  track: i.track,
  kind: i.kind,
  mode: i.mode,
  estMinutes: i.estMinutes,
  order: i.order,
  status: "TODO",
  completedOn: null,
  availableOn: i.availableOn instanceof Date ? fromDbDate(i.availableOn) : null,
  afterId: i.afterId ?? null,
  pattern: i.pattern ?? null,
  diagnostic: i.diagnostic ?? false,
  priority: i.priority ?? "CORE",
}));

describe("plan preview on the real syllabus", { timeout: 60_000 }, () => {
  const base: PlanConfig = { startDate: "2026-12-10", days: 112, tracks: ["DSA"], weekdayMinutes: 360, sundayMinutes: 720 };

  it("fits DSA alone in 16 weeks at 6 hours a day", () => {
    const p = previewPlan(items, base, "2026-12-10");
    expect(p.coreItems).toBeGreaterThan(100);
    expect(fits(p)).toBe(true);
    expect(p.lastCoreDay! <= p.endDate).toBe(true);
  });

  it("says when it doesn't fit, and how much would be left", () => {
    const p = previewPlan(items, { ...base, days: 14, weekdayMinutes: 60, sundayMinutes: 0 }, "2026-12-10");
    expect(fits(p)).toBe(false);
    expect(p.corePlanned).toBeLessThan(p.coreItems);
    expect(p.minutesAvailable).toBe(12 * 60);
  });

  it("only counts open work in the plan's tracks", () => {
    const done = items.map((i) => (i.track === "DSA" && i.order < 300 ? { ...i, status: "DONE" as const, completedOn: "2026-12-01" } : i));
    const all = previewPlan(items, base, "2026-12-10").coreItems;
    expect(previewPlan(done, base, "2026-12-10").coreItems).toBeLessThan(all);
    expect(previewPlan(items, { ...base, tracks: ["HLD"] }, "2026-12-10").coreItems).not.toBe(all);
  });
});
