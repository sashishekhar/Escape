import { describe, expect, it } from "vitest";
import { buildToday, type QueueItem, type QueueReview, type Today } from "./queue";

const START = "2026-10-13"; // Tuesday
const MON_W1 = "2026-10-19";
const TUE_W2 = "2026-10-20";
const SUN_W1 = "2026-10-18";
const MON_W3 = "2026-11-02";

let seq = 0;
function item(over: Partial<QueueItem> = {}): QueueItem {
  seq++;
  return {
    id: `i${seq}`,
    track: "DSA",
    kind: "PROBLEM",
    mode: "DESK",
    estMinutes: 35,
    order: seq,
    status: "TODO",
    completedOn: null,
    availableOn: null,
    afterId: null,
    ...over,
  };
}

function review(over: Partial<QueueReview> = {}): QueueReview {
  seq++;
  return {
    id: `r${seq}`,
    itemId: "x",
    track: "DSA",
    mode: "DESK",
    estMinutes: 35,
    dueOn: MON_W1,
    status: "PENDING",
    completedOn: null,
    ...over,
  };
}

const ids = (t: Today, key: string) => t.sections.find((s) => s.key === key)?.entries.map((e) => e.id) ?? [];

const dsaItems = (n: number) => Array.from({ length: n }, () => item());

const dayMinutes = (t: Today) => t.sections.flatMap((s) => s.entries).reduce((n, e) => n + e.estMinutes, 0);
const video = (over: Partial<QueueItem> = {}) => item({ kind: "WATCH", mode: "COMMUTE", estMinutes: 26, ...over });

describe("buildToday: one pool of time a day", () => {
  it("gives DSA the whole 6 hours when nothing else is ready", () => {
    const items = dsaItems(12);
    const t = buildToday({ date: MON_W1, startDate: START, items, reviews: [] });
    expect(ids(t, "dsa")).toEqual(items.slice(0, 10).map((i) => i.id)); // 10 × 35 = 350 of 360
  });

  it("skips a DSA problem that doesn't fit and takes a later one that does", () => {
    const items = [...dsaItems(9), item({ estMinutes: 50 }), item({ estMinutes: 20 })];
    const t = buildToday({ date: MON_W1, startDate: START, items, reviews: [] });
    // 9 × 35 = 315; the 50 would make 365, so it waits for tomorrow and the 20 goes in
    expect(ids(t, "dsa")).toEqual([...items.slice(0, 9), items[10]].map((i) => i.id));
  });

  it("gives each track its own time and DSA the rest (Build: HLD 45, AI 75)", () => {
    const recalls = [1, 2].map(() => item({ track: "HLD", kind: "RECALL", estMinutes: 30 }));
    const build = item({ track: "AI", kind: "BUILD", estMinutes: 45 });
    const t = buildToday({ date: MON_W3, startDate: START, items: [...dsaItems(12), ...recalls, build], reviews: [] });
    expect(t.phase).toBe("BUILD");
    expect(ids(t, "hld")).toEqual([recalls[0].id]); // the second recall would pass 45
    expect(ids(t, "ai")).toEqual([build.id]);
    expect(ids(t, "dsa")).toHaveLength(8); // 360 − 30 − 45 = 285: 8 × 35
  });

  it("never plans more than 6 hours on a weekday, even with oversized items", () => {
    const items = [
      item({ track: "LLD", kind: "IMPLEMENT", estMinutes: 120 }), // 2× LLD's 60
      item({ track: "AI", kind: "BUILD", estMinutes: 120 }),
      item({ track: "WEBDEV", kind: "HANDS_ON", estMinutes: 60 }),
      ...dsaItems(12),
    ];
    const t = buildToday({ date: MON_W3, startDate: START, items, reviews: [] });
    expect(dayMinutes(t)).toBeLessThanOrEqual(360);
    expect(ids(t, "lld")).toEqual([items[0].id]);
    expect(ids(t, "webdev")).toEqual([]); // 60 min: weekdays take only WebDev items up to 45 min
  });

  it("leaves items over 2× a track's budget for Sunday, unless the day has nothing else to do", () => {
    const big = item({ track: "LLD", kind: "IMPLEMENT", estMinutes: 150 });
    expect(ids(buildToday({ date: TUE_W2, startDate: START, items: [big, ...dsaItems(12)], reviews: [] }), "lld")).toEqual([]);
    expect(ids(buildToday({ date: TUE_W2, startDate: START, items: [big], reviews: [] }), "lld")).toEqual([big.id]); // spare time
    expect(ids(buildToday({ date: SUN_W1, startDate: START, items: [big], reviews: [] }), "lld")).toEqual([big.id]);
  });

  it("gives time a track can't use to the tracks that still have work", () => {
    const concepts = [1, 2, 3].map(() => item({ track: "LLD", kind: "CONCEPT", mode: "COMMUTE", estMinutes: 40 }));
    const t = buildToday({ date: MON_W3, startDate: START, items: concepts, reviews: [] });
    expect(ids(t, "lld")).toEqual(concepts.map((c) => c.id)); // 120 min, though LLD's own budget is 60
  });

  it("offers free time only when nothing anywhere can use it", () => {
    const t = buildToday({ date: MON_W1, startDate: START, items: [item({ track: "HLD", kind: "RECALL", estMinutes: 30 })], reviews: [] });
    expect(t.sections.find((s) => s.key === "free")?.budget).toBe(330);
  });

  it("halves the day on a low-energy day", () => {
    const t = buildToday({ date: MON_W1, startDate: START, items: dsaItems(12), reviews: [], lowEnergy: true });
    expect(ids(t, "dsa")).toHaveLength(5); // 180 min
  });
});

describe("buildToday: learning and doing take turns within a track", () => {
  it("alternates a track's problems with its videos and reading", () => {
    const [p1, p2, p3] = dsaItems(3);
    const v1 = video();
    const v2 = video();
    const t = buildToday({ date: MON_W1, startDate: START, items: [p1, p2, p3, v1, v2], reviews: [] });
    expect(ids(t, "dsa")).toEqual([p1.id, v1.id, p2.id, v2.id, p3.id]);
  });

  it("serves core learning before bonus learning", () => {
    const bonus = item({ track: "LLD", kind: "CONCEPT", mode: "COMMUTE", estMinutes: 30, priority: "STRETCH" });
    const core = item({ track: "LLD", kind: "CONCEPT", mode: "COMMUTE", estMinutes: 30 });
    const t = buildToday({ date: MON_W1, startDate: START, items: [bonus, core, ...dsaItems(12)], reviews: [] });
    expect(ids(t, "lld")[0]).toBe(core.id);
  });

  it("lets a long video hold back only its own queue", () => {
    const implement = item({ track: "LLD", kind: "IMPLEMENT", estMinutes: 30 });
    const long = item({ track: "LLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 162 });
    const t = buildToday({ date: MON_W3, startDate: START, items: [implement, long, ...dsaItems(12)], reviews: [] });
    expect(ids(t, "lld")).toEqual([implement.id]); // the video waits; practice doesn't
  });

  it("stops new HLD videos while 3 recalls are waiting", () => {
    const watched = [1, 2, 3].map(() => video({ track: "HLD", status: "DONE", completedOn: "2026-10-16" }));
    const recalls = watched.map((w) => item({ track: "HLD", kind: "RECALL", estMinutes: 30, afterId: w.id }));
    const next = video({ track: "HLD", estMinutes: 45 });
    const t = buildToday({ date: MON_W1, startDate: START, items: [...watched, ...recalls, next], reviews: [] });
    expect(ids(t, "hld")).not.toContain(next.id);
    expect(ids(t, "hld")).toContain(recalls[0].id);
  });

  it("pauses new AI reading while 2 build parts wait", () => {
    const guide = item({ track: "AI", kind: "CHEATSHEET", mode: "COMMUTE", estMinutes: 20, status: "DONE", completedOn: "2026-11-01" });
    const parts = [1, 2].map(() => item({ track: "AI", kind: "BUILD", estMinutes: 45, afterId: guide.id }));
    const read = item({ track: "AI", kind: "READ", mode: "COMMUTE", estMinutes: 20 });
    expect(ids(buildToday({ date: MON_W3, startDate: START, items: [guide, read, parts[0]], reviews: [] }), "ai")).toContain(read.id);
    expect(ids(buildToday({ date: MON_W3, startDate: START, items: [guide, read, ...parts], reviews: [] }), "ai")).not.toContain(read.id);
  });

  it("unlocks a follow-up only the day after its parent is done", () => {
    const watch = video({ track: "HLD", estMinutes: 45, status: "DONE", completedOn: MON_W1 });
    const recall = item({ track: "HLD", kind: "RECALL", estMinutes: 30, afterId: watch.id });
    expect(ids(buildToday({ date: MON_W1, startDate: START, items: [watch, recall], reviews: [] }), "hld")).not.toContain(recall.id);
    expect(ids(buildToday({ date: TUE_W2, startDate: START, items: [watch, recall], reviews: [] }), "hld")).toEqual([recall.id]);
  });
});

describe("buildToday: reviews", () => {
  it("puts due flashcards first in the day, up to 30 minutes", () => {
    const cards = Array.from({ length: 12 }, () => review({ mode: "COMMUTE", estMinutes: 3 }));
    const t = buildToday({ date: MON_W1, startDate: START, items: dsaItems(3), reviews: cards });
    expect(t.sections[0].key).toBe("flashcards");
    expect(ids(t, "flashcards")).toHaveLength(10);
  });

  it("puts due re-solves first in DSA but caps them so new problems still flow", () => {
    const reviews = Array.from({ length: 8 }, () => review()); // 280 min due, cap = 60% of 360 = 216
    const t = buildToday({ date: MON_W1, startDate: START, items: dsaItems(3), reviews });
    const entries = t.sections.find((s) => s.key === "dsa")!.entries;
    expect(entries.filter((e) => e.type === "review")).toHaveLength(6);
    expect(entries.filter((e) => e.type === "item")).toHaveLength(3);
    expect(entries[0].type).toBe("review");
  });

  it("ignores reviews not yet due", () => {
    const t = buildToday({ date: MON_W1, startDate: START, items: [], reviews: [review({ dueOn: "2026-10-25" })] });
    expect(t.sections.map((s) => s.key)).toEqual(["free"]);
  });

  it("never marks anything overdue: unfinished items simply stay first in line", () => {
    const items = dsaItems(4);
    const mon = buildToday({ date: MON_W1, startDate: START, items, reviews: [] });
    const tue = buildToday({ date: TUE_W2, startDate: START, items, reviews: [] });
    expect(ids(tue, "dsa")).toEqual(ids(mon, "dsa"));
  });

  it("keeps items finished today visible and counted against the budget", () => {
    const items = dsaItems(12);
    items[0] = { ...items[0], status: "DONE", completedOn: MON_W1 };
    const entries = buildToday({ date: MON_W1, startDate: START, items, reviews: [] }).sections.find((s) => s.key === "dsa")!.entries;
    expect(entries.map((e) => e.id)).toEqual(items.slice(0, 10).map((i) => i.id));
    expect(entries[0].done).toBe(true);
  });

  it("hides items before their availableOn date", () => {
    // Career tasks are weekly, so they come from Sunday's Career block (no weekday Career time in Build)
    const apply = item({ track: "CAREER", kind: "TASK", estMinutes: 60, availableOn: "2026-10-29" });
    expect(ids(buildToday({ date: SUN_W1, startDate: START, items: [apply], reviews: [] }), "career")).toEqual([]);
    expect(ids(buildToday({ date: "2026-11-01", startDate: START, items: [apply], reviews: [] }), "career")).toEqual([apply.id]);
  });
});

describe("buildToday: day modes", () => {
  const busy = () => ({
    items: [...dsaItems(4), video({ track: "HLD", estMinutes: 45 })],
    reviews: [review({ mode: "COMMUTE", estMinutes: 3 }), review({ mode: "DESK" })],
  });

  it("plans nothing on an off day except optional due flashcards", () => {
    const t = buildToday({ date: MON_W1, startDate: START, ...busy(), dayMode: "OFF" });
    expect(t.dayMode).toBe("OFF");
    expect(t.sections.map((s) => [s.key, s.title, s.entries.length])).toEqual([["rest", "Day off", 0], ["flashcards", "Optional flashcards", 1]]);
  });

  it("is a rest day on Sunday too", () => {
    const t = buildToday({ date: SUN_W1, startDate: START, ...busy(), dayMode: "OFF" });
    expect(t.dayType).toBe("SUNDAY");
    expect(t.sections.map((s) => s.key)).toEqual(["rest"]);
  });

  it("shows only the warm-up on an interview day", () => {
    const t = buildToday({ date: MON_W1, startDate: START, ...busy(), dayMode: "INTERVIEW" });
    expect(t.sections.map((s) => [s.key, s.budget])).toEqual([["warmup", 30]]);
  });

  it("still treats lowEnergy as Easy mode", () => {
    expect(buildToday({ date: MON_W1, startDate: START, ...busy(), lowEnergy: true }).dayMode).toBe("EASY");
  });
});

describe("buildToday: mocks in the first Perform week", () => {
  it("puts a timed set first on week-15 Mon/Wed/Fri, out of the DSA time", () => {
    const t = buildToday({ date: "2027-01-25", startDate: START, items: dsaItems(6), reviews: [] });
    expect([t.week, t.phase]).toEqual([15, "PERFORM"]);
    expect(t.sections[0]).toMatchObject({ key: "mock", budget: 60 });
    expect(t.sections[0].block?.url).toBe("/mock");
    expect(t.sections.find((s) => s.key === "dsa")!.budget).toBe(300); // 360 − 60 mock, other tracks empty
  });

  it("has no mock block on other days, in the final week, on Sundays or before Perform", () => {
    for (const date of ["2027-01-19", "2027-01-27", "2027-01-24", "2026-11-30"]) {
      expect(buildToday({ date, startDate: START, items: dsaItems(3), reviews: [] }).sections.some((s) => s.key === "mock"), date).toBe(false);
    }
  });
});

describe("buildToday: final-week sweep", () => {
  const W16 = "2027-01-27"; // Wednesday of week 16, the last program week
  const later = "2027-03-01";

  it("pulls every FAILED/HINTED rematch forward and lets rematches fill the DSA block", () => {
    const weak = [1, 2, 3].map(() => review({ dueOn: later, weak: true, estMinutes: 20 }));
    const notWeak = review({ dueOn: later, estMinutes: 20 });
    const t = buildToday({ date: W16, startDate: START, items: dsaItems(3), reviews: [...weak, notWeak] });
    expect(ids(t, "dsa").slice(0, 3)).toEqual(weak.map((r) => r.id));
    expect(ids(t, "dsa")).not.toContain(notWeak.id);
  });

  it("leaves weak rematches on schedule before the final week", () => {
    const weak = review({ dueOn: later, weak: true });
    const t = buildToday({ date: "2027-01-25", startDate: START, items: dsaItems(2), reviews: [weak] });
    expect(ids(t, "dsa")).not.toContain(weak.id);
  });
});

describe("buildToday: keep warm after the program", () => {
  const AFTER = "2027-02-08"; // Monday, day 119
  const SUNDAY_AFTER = "2027-02-07";
  const mixed = () => [
    ...dsaItems(4),
    video({ track: "HLD", estMinutes: 45 }),
    item({ track: "LLD", kind: "IMPLEMENT", estMinutes: 30 }),
    item({ track: "WEBDEV", estMinutes: 20 }),
  ];

  it("switches to a light plan: under 3 hours, practice only, no new lectures", () => {
    const t = buildToday({ date: AFTER, startDate: START, items: mixed(), reviews: [review({ mode: "COMMUTE", estMinutes: 3, dueOn: AFTER })] });
    expect(t.phase).toBe("KEEP_WARM");
    expect(t.sections.map((s) => s.key)).toEqual(["flashcards", "dsa", "lld"]);
    expect(dayMinutes(t)).toBeLessThanOrEqual(165);
  });

  it("treats Sunday as a normal light day", () => {
    const t = buildToday({ date: SUNDAY_AFTER, startDate: START, items: mixed(), reviews: [] });
    expect(t.dayType).toBe("SUNDAY");
    expect(t.sections.some((s) => s.key === "contest")).toBe(false);
    expect(t.sections.map((s) => s.key)).toContain("dsa");
  });

  it("is still the full plan on the last day (Sun 31 Jan), and keep-warm the day after", () => {
    const last = buildToday({ date: "2027-01-31", startDate: START, items: mixed(), reviews: [] });
    expect([last.phase, last.day, last.week]).toEqual(["PERFORM", 111, 16]);
    expect(last.sections[0].key).toBe("contest");
    expect(buildToday({ date: "2027-02-01", startDate: START, items: mixed(), reviews: [] }).phase).toBe("KEEP_WARM");
  });
});

describe("buildToday: DSA revision before solving", () => {
  const revise = (pattern: string, over: Partial<QueueItem> = {}) => item({ kind: "REVISE", pattern, estMinutes: 25, ...over });
  const problem = (pattern: string, over: Partial<QueueItem> = {}) => item({ pattern, ...over });

  it("holds a pattern's problems until its revision is done, and serves the revision first", () => {
    const r = revise("Graphs");
    const diag = problem("Graphs", { diagnostic: true });
    const other = problem("Arrays");
    const t = buildToday({ date: MON_W1, startDate: START, items: [r, diag, other], reviews: [] });
    expect(ids(t, "dsa")).toEqual([r.id, other.id]);
  });

  it("releases them once the revision is done (same day) or skipped", () => {
    const diag = problem("Graphs", { diagnostic: true });
    const done = revise("Graphs", { status: "DONE", completedOn: MON_W1 });
    expect(ids(buildToday({ date: MON_W1, startDate: START, items: [done, diag], reviews: [] }), "dsa")).toContain(diag.id);
    const skipped = revise("Graphs", { status: "SKIPPED" });
    expect(ids(buildToday({ date: MON_W1, startDate: START, items: [skipped, diag], reviews: [] }), "dsa")).toEqual([diag.id]);
  });
});

describe("buildToday: WebDev", () => {
  const long = (over: Partial<QueueItem> = {}) => item({ track: "WEBDEV", kind: "WALKTHROUGH", estMinutes: 60, ...over });
  const exercise = () => item({ track: "WEBDEV", kind: "EXERCISE", estMinutes: 20 });

  it("gives weekdays a short exercise, never a long task, even in the Perform weeks", () => {
    const items = [long(), exercise(), ...dsaItems(12)];
    for (const date of [MON_W1, "2027-01-19"]) {
      expect(ids(buildToday({ date, startDate: START, items, reviews: [] }), "webdev"), date).toEqual([items[1].id]);
    }
  });

  it("gives Sunday's block to long core tasks first, then bonus, then exercises", () => {
    const bonus = long({ priority: "STRETCH", estMinutes: 90 });
    const core = long({ priority: "CORE", estMinutes: 60 });
    const ex = exercise();
    const t = buildToday({ date: SUN_W1, startDate: START, items: [ex, bonus, core, ...dsaItems(20)], reviews: [] });
    expect(ids(t, "webdev")).toEqual([core.id, ex.id]);
  });
});

describe("buildToday: Sunday (12 hours)", () => {
  it("uses the Sunday template, contest first and retro last, within 12 hours", () => {
    const t = buildToday({ date: SUN_W1, startDate: START, items: dsaItems(30), reviews: [] });
    expect(t.dayType).toBe("SUNDAY");
    expect(t.sections[0].key).toBe("contest");
    expect(t.sections.at(-1)!.key).toBe("retro");
    const blocks = t.sections.filter((s) => s.block).reduce((n, s) => n + s.budget, 0);
    expect(dayMinutes(t) + blocks).toBeLessThanOrEqual(720);
  });

  it("includes videos and reading, not just practice", () => {
    const watch = video({ track: "HLD", estMinutes: 45 });
    expect(ids(buildToday({ date: SUN_W1, startDate: START, items: [watch], reviews: [] }), "hld")).toEqual([watch.id]);
  });

  it("gives AI its block, and DSA gets the time while there's no AI work", () => {
    const part = item({ track: "AI", kind: "BUILD", estMinutes: 60 });
    const sun = "2026-11-01";
    const withAi = buildToday({ date: sun, startDate: START, items: [part, ...dsaItems(30)], reviews: [] });
    expect(ids(withAi, "ai")).toEqual([part.id]);
    const without = buildToday({ date: sun, startDate: START, items: dsaItems(30), reviews: [] });
    expect(without.sections.find((s) => s.key === "upsolve")!.budget).toBe(withAi.sections.find((s) => s.key === "upsolve")!.budget + 60);
  });

  it("catches up on any leftover reviews, flashcards included", () => {
    const card = review({ mode: "COMMUTE", estMinutes: 3, dueOn: "2026-10-16" });
    expect(ids(buildToday({ date: SUN_W1, startDate: START, items: [], reviews: [card] }), "reviews")).toEqual([card.id]);
  });
});

describe("buildToday: adaptive DSA order", () => {
  it("serves the weakest pattern first once there are solves, and backlog order before", () => {
    const strong = item({ pattern: "Arrays" });
    const weak = item({ pattern: "Graphs" });
    const plain = buildToday({ date: MON_W1, startDate: START, items: [strong, weak], reviews: [] });
    expect(ids(plain, "dsa")).toEqual([strong.id, weak.id]);
    const adaptive = buildToday({
      date: MON_W1,
      startDate: START,
      items: [strong, weak],
      reviews: [],
      dsaStrength: new Map([["Graphs", 0.2], ["Arrays", 0.9]]),
    });
    expect(ids(adaptive, "dsa")).toEqual([weak.id, strong.id]);
  });

  it("keeps a problem cleared today in place instead of reshuffling it", () => {
    const done = item({ pattern: "Arrays", status: "DONE", completedOn: MON_W1 });
    const weak = item({ pattern: "Graphs" });
    const t = buildToday({ date: MON_W1, startDate: START, items: [done, weak], reviews: [], dsaStrength: new Map([["Graphs", 0.1]]) });
    expect(ids(t, "dsa")).toEqual([done.id, weak.id]);
  });
});

describe("buildToday: program calendar", () => {
  it("reports day and week relative to the start date", () => {
    const t = buildToday({ date: MON_W3, startDate: START, items: [], reviews: [] });
    expect(t.day).toBe(21);
    expect(t.week).toBe(3);
  });

  it("treats build days before the start as week 1 with a non-positive day", () => {
    const t = buildToday({ date: "2026-10-12", startDate: START, items: [], reviews: [] });
    expect(t.day).toBe(0);
    expect(t.week).toBe(1);
  });
});
