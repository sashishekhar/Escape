import { describe, expect, it } from "vitest";
import type { QueueItem } from "./queue";
import { planRoadmap } from "./roadmap";

const START = "2026-10-13";
let n = 0;
const item = (over: Partial<QueueItem> = {}): QueueItem => ({
  id: `i${++n}`,
  track: "DSA",
  kind: "PROBLEM",
  mode: "DESK",
  estMinutes: 60,
  order: n,
  status: "TODO",
  completedOn: null,
  availableOn: null,
  afterId: null,
  ...over,
});

describe("planRoadmap", () => {
  it("plans each item on the day the planner would serve it, in backlog order", () => {
    const items = Array.from({ length: 7 }, () => item());
    const { plannedOn } = planRoadmap({ items, startDate: START, until: "2026-10-19" });
    // A 6-hour weekday: six 60-min problems on day 1, the seventh on day 2
    expect(items.map((i) => plannedOn.get(i.id))).toEqual([START, START, START, START, START, START, "2026-10-14"]);
  });

  it("is the same however far along you are, and leaves skipped items unplanned", () => {
    const items = [item({ status: "DONE", completedOn: "2026-10-20" }), item(), item({ status: "SKIPPED" })];
    const { plannedOn } = planRoadmap({ items, startDate: START, until: "2026-10-19" });
    expect(plannedOn.get(items[0].id)).toBe(START);
    expect(plannedOn.get(items[1].id)).toBe(START);
    expect(plannedOn.has(items[2].id)).toBe(false);
  });

  it("puts a follow-up at least a day after its parent", () => {
    const watch = item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 30 });
    const recall = item({ track: "HLD", kind: "RECALL", estMinutes: 30, afterId: watch.id });
    const { plannedOn } = planRoadmap({ items: [watch, recall], startDate: START, until: "2026-10-19" });
    expect(plannedOn.get(watch.id)).toBe(START);
    expect(plannedOn.get(recall.id)).toBe("2026-10-14");
  });
});
