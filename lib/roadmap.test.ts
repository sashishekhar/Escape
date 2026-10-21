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
    const items = Array.from({ length: 5 }, () => item());
    const { plannedOn } = planRoadmap({ items, startDate: START, days: 7 });
    // 180-min weekday desk on day 1: three 60-min problems, then the next two on day 2
    expect(items.map((i) => plannedOn.get(i.id))).toEqual([START, START, START, "2026-10-14", "2026-10-14"]);
  });

  it("is the same however far along you are, and leaves skipped items unplanned", () => {
    const items = [item({ status: "DONE", completedOn: "2026-10-20" }), item(), item({ status: "SKIPPED" })];
    const { plannedOn } = planRoadmap({ items, startDate: START, days: 7 });
    expect(plannedOn.get(items[0].id)).toBe(START);
    expect(plannedOn.get(items[1].id)).toBe(START);
    expect(plannedOn.has(items[2].id)).toBe(false);
  });

  it("puts a follow-up at least a day after its parent", () => {
    const watch = item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 30 });
    const recall = item({ track: "HLD", kind: "RECALL", estMinutes: 30, afterId: watch.id });
    const { plannedOn } = planRoadmap({ items: [watch, recall], startDate: START, days: 7 });
    expect(plannedOn.get(watch.id)).toBe(START);
    expect(plannedOn.get(recall.id)).toBe("2026-10-14");
  });
});
