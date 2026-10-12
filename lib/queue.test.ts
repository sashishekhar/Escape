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

const ids = (t: Today, key: string, part: "desk" | "commute" = "desk") =>
  t[part].find((s) => s.key === key)?.entries.map((e) => e.id) ?? [];

const dsaItems = (n: number) => Array.from({ length: n }, () => item());

describe("buildToday: filling the desk", () => {
  it("skips a DSA problem that doesn't fit and takes a later one that does", () => {
    const items = [item({ estMinutes: 35 }), item({ estMinutes: 35 }), item({ estMinutes: 35 }), item({ estMinutes: 50 }), item({ estMinutes: 35 })];
    const t = buildToday({ date: MON_W1, startDate: START, items, reviews: [] });
    // 180 desk: 35 + 35 + 35 + 50 = 155; the last 35 would make 190, so it waits
    expect(ids(t, "dsa")).toEqual([items[0].id, items[1].id, items[2].id, items[3].id]);
    const tight = [item({ estMinutes: 35 }), item({ estMinutes: 35 }), item({ estMinutes: 35 }), item({ estMinutes: 35 }), item({ estMinutes: 50 }), item({ estMinutes: 20 })];
    const t2 = buildToday({ date: MON_W1, startDate: START, items: tight, reviews: [] });
    expect(ids(t2, "dsa")).toEqual([tight[0].id, tight[1].id, tight[2].id, tight[3].id, tight[5].id]); // 140 + 20; the 50 waits for tomorrow
  });

  it("never plans more desk time than the day has, even with an oversized design item", () => {
    const items = [
      item({ track: "LLD", kind: "IMPLEMENT", estMinutes: 120 }),
      item({ track: "WEBDEV", kind: "HANDS_ON", estMinutes: 40 }),
      item({ track: "CAREER", kind: "TASK", estMinutes: 30 }),
      ...dsaItems(3),
    ];
    const t = buildToday({ date: MON_W3, startDate: START, items, reviews: [] });
    const desk = t.desk.flatMap((s) => s.entries).reduce((n, e) => n + e.estMinutes, 0);
    expect(desk).toBeLessThanOrEqual(180);
    expect(ids(t, "sd")).toEqual([items[0].id]);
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

describe("buildToday: day modes", () => {
  const busy = () => ({
    items: [...dsaItems(4), item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 45 })],
    reviews: [review({ mode: "COMMUTE", estMinutes: 3 }), review({ mode: "DESK" })],
  });

  it("plans nothing on an off day except optional due flashcards", () => {
    const t = buildToday({ date: MON_W1, startDate: START, ...busy(), dayMode: "OFF" });
    expect(t.dayMode).toBe("OFF");
    expect(t.desk.map((s) => s.key)).toEqual(["rest"]);
    expect(t.desk[0].entries).toEqual([]);
    expect(t.commute.map((s) => [s.key, s.title, s.entries.length])).toEqual([["flashcards", "Optional flashcards", 1]]);
  });

  it("is a rest day on Sunday too", () => {
    const t = buildToday({ date: SUN_W1, startDate: START, ...busy(), dayMode: "OFF" });
    expect(t.dayType).toBe("SUNDAY");
    expect(t.desk.map((s) => s.key)).toEqual(["rest"]);
  });

  it("shows only the warm-up on an interview day", () => {
    const t = buildToday({ date: MON_W1, startDate: START, ...busy(), dayMode: "INTERVIEW" });
    expect(t.commute).toEqual([]);
    expect(t.desk.map((s) => [s.key, s.budget])).toEqual([["warmup", 30]]);
  });

  it("still treats lowEnergy as Easy mode", () => {
    expect(buildToday({ date: MON_W1, startDate: START, ...busy(), lowEnergy: true }).dayMode).toBe("EASY");
  });
});

describe("buildToday: week-7 mocks", () => {
  it("puts a timed set first on week-7 Mon/Wed/Fri, out of the DSA time", () => {
    const t = buildToday({ date: "2026-11-30", startDate: START, items: dsaItems(6), reviews: [] });
    expect(t.week).toBe(7);
    expect(t.desk[0]).toMatchObject({ key: "mock", budget: 60 });
    expect(t.desk[0].block?.url).toBe("/mock");
    expect(t.desk.find((s) => s.key === "dsa")!.budget).toBe(120); // 180 desk − 60 mock, SD/WebDev/Career empty
  });

  it("has no mock block on other days, in week 8 or on Sundays", () => {
    expect(buildToday({ date: "2026-12-01", startDate: START, items: dsaItems(3), reviews: [] }).desk.some((s) => s.key === "mock")).toBe(false);
    expect(buildToday({ date: "2026-12-07", startDate: START, items: dsaItems(3), reviews: [] }).desk.some((s) => s.key === "mock")).toBe(false);
    expect(buildToday({ date: "2026-11-29", startDate: START, items: dsaItems(3), reviews: [] }).desk.some((s) => s.key === "mock")).toBe(false);
  });
});

describe("buildToday: week-8 sweep", () => {
  const W8 = "2026-12-07"; // Monday, the last day of week 8
  const later = "2026-12-30";

  it("pulls every FAILED/HINTED rematch forward and lets rematches fill the DSA block", () => {
    const weak = [1, 2, 3].map(() => review({ dueOn: later, weak: true, estMinutes: 20 }));
    const notWeak = review({ dueOn: later, estMinutes: 20 });
    const t = buildToday({ date: W8, startDate: START, items: dsaItems(3), reviews: [...weak, notWeak] });
    expect(ids(t, "dsa").slice(0, 3)).toEqual(weak.map((r) => r.id));
    expect(ids(t, "dsa")).not.toContain(notWeak.id);
  });

  it("leaves weak rematches on schedule before week 8", () => {
    const weak = review({ dueOn: later, weak: true });
    const t = buildToday({ date: "2026-11-30", startDate: START, items: dsaItems(2), reviews: [weak] });
    expect(ids(t, "dsa")).not.toContain(weak.id);
  });
});

describe("buildToday: keep warm after the 8 weeks", () => {
  const AFTER = "2026-12-14"; // Monday, day 63
  const SUNDAY_AFTER = "2026-12-13";
  const mixed = () => [
    ...dsaItems(4),
    item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 45 }),
    item({ track: "LLD", kind: "IMPLEMENT", estMinutes: 30 }),
    item({ track: "WEBDEV", estMinutes: 20 }),
  ];

  it("switches to a light plan: two DSA problems, 30 min of design, no new lectures", () => {
    const t = buildToday({ date: AFTER, startDate: START, items: mixed(), reviews: [review({ mode: "COMMUTE", estMinutes: 3, dueOn: AFTER })] });
    expect(t.phase).toBe("KEEP_WARM");
    expect(t.desk.map((s) => s.key)).toEqual(["dsa", "sd"]);
    expect(ids(t, "dsa")).toHaveLength(2); // 2 × 35 within 75
    expect(t.commute.map((s) => s.key)).toEqual(["flashcards"]);
  });

  it("treats Sunday as a normal light day", () => {
    const t = buildToday({ date: SUNDAY_AFTER, startDate: START, items: mixed(), reviews: [] });
    expect(t.dayType).toBe("SUNDAY");
    expect(t.desk.some((s) => s.key === "contest")).toBe(false);
    expect(t.desk.map((s) => s.key)).toContain("dsa");
  });

  it("is still the full plan on the last day of week 8", () => {
    expect(buildToday({ date: "2026-12-07", startDate: START, items: mixed(), reviews: [] }).phase).toBe("PERFORM");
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

describe("buildToday: WebDev slots", () => {
  const long = (over: Partial<QueueItem> = {}) => item({ track: "WEBDEV", kind: "WALKTHROUGH", estMinutes: 60, ...over });
  const exercise = () => item({ track: "WEBDEV", kind: "EXERCISE", estMinutes: 20 });

  it("gives the weekday slot a short exercise, never a long task, even in week 7", () => {
    const items = [long(), exercise(), ...dsaItems(6)];
    for (const date of [MON_W1, "2026-11-24"]) {
      const t = buildToday({ date, startDate: START, items, reviews: [] });
      expect(ids(t, "webdev"), date).toEqual([items[1].id]);
    }
  });

  it("gives Sunday's block to long core tasks first, then bonus, then exercises", () => {
    const bonus = long({ priority: "STRETCH", estMinutes: 90 });
    const core = long({ priority: "CORE", estMinutes: 60 });
    const ex = exercise();
    const t = buildToday({ date: SUN_W1, startDate: START, items: [ex, bonus, core], reviews: [] });
    expect(ids(t, "webdev")).toEqual([core.id, ex.id]);
  });
});

describe("buildToday: weekday", () => {
  it("gives DSA the whole 3h desk when nothing else is ready", () => {
    const items = dsaItems(6);
    const t = buildToday({ date: MON_W1, startDate: START, items, reviews: [] });
    expect(t.phase).toBe("REACTIVATE");
    expect(ids(t, "dsa")).toEqual(items.slice(0, 5).map((i) => i.id)); // 5 × 35 = 175
  });

  it("gives DSA what system design leaves, per phase (45 min SD in weeks 1–2, 60 in Build)", () => {
    const recalls = () => [1, 2].map(() => item({ track: "HLD", kind: "RECALL", estMinutes: 30 }));
    const w1 = buildToday({ date: MON_W1, startDate: START, items: [...dsaItems(6), ...recalls()], reviews: [] });
    expect(ids(w1, "sd")).toHaveLength(1);
    expect(ids(w1, "dsa")).toHaveLength(4); // 150 min
    const w3 = buildToday({ date: MON_W3, startDate: START, items: [...dsaItems(6), ...recalls()], reviews: [] });
    expect(w3.phase).toBe("BUILD");
    expect(ids(w3, "sd")).toHaveLength(2);
    expect(ids(w3, "dsa")).toHaveLength(3); // 120 min
  });

  it("puts due re-solves first but caps them so new problems still flow", () => {
    const items = dsaItems(3);
    const reviews = [review(), review(), review(), review()]; // 140 min due, cap = 108
    const t = buildToday({ date: MON_W1, startDate: START, items, reviews });
    const entries = t.desk.find((s) => s.key === "dsa")!.entries;
    expect(entries.filter((e) => e.type === "review")).toHaveLength(3);
    expect(entries.filter((e) => e.type === "item")).toHaveLength(2);
    expect(entries[0].type).toBe("review");
  });

  it("ignores reviews not yet due", () => {
    const t = buildToday({
      date: MON_W1,
      startDate: START,
      items: [],
      reviews: [review({ dueOn: "2026-10-25" })],
    });
    expect(t.desk).toHaveLength(0);
  });

  it("never marks anything overdue: unfinished items simply stay first in line", () => {
    const items = dsaItems(4);
    const mon = buildToday({ date: MON_W1, startDate: START, items, reviews: [] });
    const tue = buildToday({ date: TUE_W2, startDate: START, items, reviews: [] });
    expect(ids(tue, "dsa")).toEqual(ids(mon, "dsa"));
  });

  it("keeps items finished today visible and counted against the budget", () => {
    const items = dsaItems(6);
    items[0] = { ...items[0], status: "DONE", completedOn: MON_W1 };
    const t = buildToday({ date: MON_W1, startDate: START, items, reviews: [] });
    const entries = t.desk.find((s) => s.key === "dsa")!.entries;
    expect(entries.map((e) => e.id)).toEqual(items.slice(0, 5).map((i) => i.id));
    expect(entries[0].done).toBe(true);
  });

  it("leads with HLD on Mon/Wed/Fri and LLD on Tue/Thu/Sat", () => {
    const hld = item({ track: "HLD", kind: "RECALL", estMinutes: 30 });
    const lld = item({ track: "LLD", kind: "CONCEPT", estMinutes: 30 });
    expect(ids(buildToday({ date: MON_W1, startDate: START, items: [hld, lld], reviews: [] }), "sd")[0]).toBe(hld.id);
    expect(ids(buildToday({ date: TUE_W2, startDate: START, items: [hld, lld], reviews: [] }), "sd")[0]).toBe(lld.id);
  });

  it("leaves items over 2× the budget (e.g. 120-min LLD builds) for Sunday", () => {
    const big = item({ track: "LLD", kind: "IMPLEMENT", estMinutes: 120 });
    const t = buildToday({ date: TUE_W2, startDate: START, items: [big], reviews: [] });
    expect(ids(t, "sd")).toEqual([]);
    const sun = buildToday({ date: SUN_W1, startDate: START, items: [big], reviews: [] });
    expect(ids(sun, "lld")).toEqual([big.id]);
  });

  it("unlocks a follow-up only the day after its parent is done", () => {
    const watch = item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 45, status: "DONE", completedOn: MON_W1 });
    const recall = item({ track: "HLD", kind: "RECALL", estMinutes: 30, afterId: watch.id });
    const items = [watch, recall];
    expect(ids(buildToday({ date: MON_W1, startDate: START, items, reviews: [] }), "sd")).toEqual([]);
    expect(ids(buildToday({ date: TUE_W2, startDate: START, items, reviews: [] }), "sd")).toEqual([recall.id]);
  });

  it("hides items before their availableOn date", () => {
    const apply = item({ track: "CAREER", kind: "TASK", estMinutes: 10, availableOn: "2026-10-29" });
    expect(ids(buildToday({ date: MON_W1, startDate: START, items: [apply], reviews: [] }), "career")).toEqual([]);
    expect(ids(buildToday({ date: MON_W3, startDate: START, items: [apply], reviews: [] }), "career")).toEqual([apply.id]);
  });

  it("halves budgets on a low-energy day", () => {
    const items = dsaItems(6);
    const t = buildToday({ date: MON_W1, startDate: START, items, reviews: [], lowEnergy: true });
    expect(ids(t, "dsa")).toHaveLength(2); // 90 min
  });
});

describe("buildToday: commute", () => {
  it("interleaves the tracks' videos after flashcards, starting with a different track each day", () => {
    const h = item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 40 });
    const w = item({ track: "WEBDEV", kind: "CONCEPT", mode: "COMMUTE", estMinutes: 40 });
    const l = item({ track: "LLD", kind: "CONCEPT", mode: "COMMUTE", estMinutes: 40 });
    const h2 = item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 40 });
    const card = review({ mode: "COMMUTE", estMinutes: 3 });
    const t = buildToday({ date: MON_W1, startDate: START, items: [h, h2, w, l], reviews: [card] });
    expect(ids(t, "flashcards", "commute")).toEqual([card.id]);
    expect(ids(t, "watch", "commute")).toEqual([w.id, l.id, h.id, h2.id]); // day 7: WebDev's turn to start
    const tue = buildToday({ date: START, startDate: START, items: [h, h2, w, l], reviews: [card] });
    expect(ids(tue, "watch", "commute")).toEqual([h.id, w.id, l.id, h2.id]); // day 1: HLD starts
  });

  it("fills the commute with core items from every track before any bonus one", () => {
    const bonus = item({ track: "LLD", kind: "CONCEPT", mode: "COMMUTE", estMinutes: 60, priority: "STRETCH" });
    const core = [1, 2, 3].map(() => item({ track: "DSA", kind: "WATCH", mode: "COMMUTE", estMinutes: 40 }));
    const t = buildToday({ date: "2026-10-16", startDate: START, items: [bonus, ...core], reviews: [] }); // LLD's day to start
    expect(ids(t, "watch", "commute")).toEqual([...core.map((c) => c.id), bonus.id]); // even on LLD's day, its bonus waits for the core
  });

  it("lets a long video hold back only its own track, and go first on its track's day", () => {
    const long = item({ track: "LLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 162 });
    const reads = [1, 2, 3].map(() => item({ track: "DSA", kind: "STUDY", mode: "COMMUTE", estMinutes: 10 }));
    const cards = Array.from({ length: 10 }, () => review({ mode: "COMMUTE", estMinutes: 3, dueOn: START }));
    // Day 2 (DSA starts): the long LLD video doesn't fit after 30 min of flashcards and a read, but doesn't block the reads
    const day2 = buildToday({ date: "2026-10-14", startDate: START, items: [long, ...reads], reviews: cards });
    expect(ids(day2, "watch", "commute")).toEqual(reads.map((r) => r.id));
    // Day 4 (LLD starts): it goes first, the reads fill what's left, and the commute stays within 180
    const day4 = buildToday({ date: "2026-10-16", startDate: START, items: [long, ...reads], reviews: cards });
    expect(ids(day4, "watch", "commute")[0]).toBe(long.id);
    const total = day4.commute.flatMap((s) => s.entries).reduce((m, e) => m + e.estMinutes, 0);
    expect(total).toBeLessThanOrEqual(180);
  });

  it("stops new HLD videos while 3 recalls are waiting, and offers free listening instead", () => {
    const watched = [1, 2, 3].map(() =>
      item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", status: "DONE", completedOn: "2026-10-16" })
    );
    const recalls = watched.map((w) => item({ track: "HLD", kind: "RECALL", estMinutes: 30, afterId: w.id }));
    const next = item({ track: "HLD", kind: "WATCH", mode: "COMMUTE", estMinutes: 45 });
    const t = buildToday({ date: MON_W1, startDate: START, items: [...watched, ...recalls, next], reviews: [] });
    expect(ids(t, "watch", "commute")).toEqual([]);
    expect(t.commute.find((s) => s.key === "free")).toBeDefined();
  });
});

describe("buildToday: Sunday", () => {
  it("uses the Sunday template with no commute", () => {
    const t = buildToday({ date: SUN_W1, startDate: START, items: dsaItems(3), reviews: [] });
    expect(t.dayType).toBe("SUNDAY");
    expect(t.commute).toEqual([]);
    expect(t.desk[0].key).toBe("contest");
    expect(t.desk.at(-1)!.key).toBe("retro");
  });

  it("catches up on any leftover reviews, commute flashcards included", () => {
    const card = review({ mode: "COMMUTE", estMinutes: 3, dueOn: "2026-10-16" });
    const t = buildToday({ date: SUN_W1, startDate: START, items: [], reviews: [card] });
    expect(ids(t, "reviews")).toEqual([card.id]);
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
