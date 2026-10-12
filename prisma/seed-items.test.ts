import { describe, expect, it } from "vitest";
import { addDays, fromDbDate, type ISODate } from "../lib/dates";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { CHEATSHEETS, GUIDES, REFRESHERS, WALKTHROUGHS, walkthroughProject } from "../lib/guides";
import { JS_WRITEUPS, PREMIUM_WRITEUPS, STUDY_WRITEUPS, WRITEUPS } from "../lib/problems";
import { PROGRAM_START, PROGRAM_WEEKS } from "../lib/program";
import { buildToday, type QueueItem, type QueueReview } from "../lib/queue";
import { nextReview, planReviews, isReviewSuccess } from "../lib/review";
import type { Result, Track } from "../lib/types";
import { buildSeedItems, isSeedKey, videoMinutes, newItemOrders, seedUpdate, staleSeedKeys } from "./seed-items";

const seeds = buildSeedItems();
const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

describe("seed data", () => {
  it("has unique keys", () => {
    expect(new Set(seeds.map((s) => s.key)).size).toBe(seeds.length);
  });

  it("lists every parent before its follow-up", () => {
    const seen = new Set<string>();
    for (const s of seeds) {
      if (s.afterKey) expect(seen.has(s.afterKey), s.key).toBe(true);
      seen.add(s.key);
    }
  });

  it("starts the DSA backlog with each pattern's revision, then its one diagnostic problem", () => {
    const dsa = seeds.filter((s) => s.track === "DSA" && s.mode === "DESK").sort((a, b) => a.order - b.order);
    const diagnostics = dsa.filter((s) => s.diagnostic);
    const early = dsa.slice(0, diagnostics.length + REFRESHERS.length);
    expect(early.every((s) => s.diagnostic || s.kind === "REVISE")).toBe(true);
    expect(new Set(diagnostics.map((s) => s.pattern)).size).toBe(diagnostics.length);
    for (const r of early.filter((s) => s.kind === "REVISE")) {
      const diag = early.find((s) => s.diagnostic && s.pattern === r.pattern);
      expect(diag && diag.order > r.order, r.key).toBe(true);
    }
  });

  it("never makes a problem Striver solves in a revision video a diagnostic", () => {
    const solved = new Set((JSON.parse(readFileSync("seed/striver.json", "utf8")) as { videos: { solves?: string[] }[] }[]).flatMap((p) => p.videos.flatMap((v) => v.solves ?? [])));
    const dsaPatterns = new Set(seeds.filter((s) => s.track === "DSA" && s.kind === "PROBLEM").map((s) => s.pattern));
    for (const d of seeds.filter((s) => s.diagnostic)) {
      // Trie's only core problem is the one in its video, so it stays (re-implemented from memory)
      if (d.pattern !== "Trie") expect(solved.has(d.key.replace(/^dsa:/, "")), d.key).toBe(false);
    }
    expect(dsaPatterns.size).toBeGreaterThan(0);
  });
});

describe("SEED_SYNC", () => {
  it("finds dropped syllabus items, never custom items or applications", () => {
    const stale = staleSeedKeys(seeds, [seeds[0].key, "dsa:hand-of-straights", "hld:old-topic:recall", "custom:abc", "app:xyz"]);
    expect(stale).toEqual(["dsa:hand-of-straights", "hld:old-topic:recall"]);
    expect(isSeedKey("custom:abc")).toBe(false);
  });
});

describe("LLD syllabus (Coder Army's System Design course)", () => {
  const rows = JSON.parse(readFileSync("seed/lld.json", "utf8")) as { title: string; by?: string; note?: string; priority: string }[];

  it("covers all 40 lectures, in course order", () => {
    const lectures = rows.filter((r) => r.by === "Coder Army").map((r) => Number(/lecture (\d+)/.exec(r.note ?? "")?.[1]));
    expect(lectures).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it("serves core lectures and builds before bonus ones", () => {
    const lld = seeds.filter((s) => s.track === "LLD").sort((a, b) => a.order - b.order);
    const firstBonus = lld.findIndex((s) => s.priority === "STRETCH");
    expect(lld.slice(firstBonus).every((s) => s.priority === "STRETCH")).toBe(true);
  });
});

describe("video time", () => {
  it("is 1.5x the real length, rounded up to the minute", () => {
    expect(videoMinutes(650)).toBe(17);
    expect(videoMinutes(60)).toBe(2);
  });

  it("pins every video row to a specific video with its real length, and fits a commute", () => {
    for (const f of ["hld", "lld", "webdev"]) {
      const rows = JSON.parse(readFileSync(`seed/${f}.json`, "utf8")) as { title: string; query?: string; video?: string; playlist?: string; seconds?: number }[];
      for (const r of rows.filter((r) => r.query || r.video || r.playlist)) {
        expect(r.video, `${f}: ${r.title}`).toMatch(/^[\w-]{11}$/);
        expect(r.seconds, `${f}: ${r.title}`).toBeGreaterThan(120);
      }
    }
    for (const s of seeds.filter((s) => /youtube\.com/.test(s.url ?? ""))) {
      expect(s.url, s.key).toMatch(/watch\?v=/);
      expect(s.estMinutes, s.key).toBeLessThanOrEqual(180);
    }
  });
});

describe("curriculum sources", () => {
  it("links specific videos or playlists only by ID, and everything else by search", () => {
    for (const s of seeds.filter((x) => x.url?.includes("youtube.com"))) {
      expect(s.url, s.key).toMatch(/^https:\/\/www\.youtube\.com\/(watch\?v=[\w-]{11}|playlist\?list=[\w-]+|results\?search_query=.+)$/);
    }
  });

  it("points each recall at a written breakdown or real write-up when there is one", () => {
    const recall = seeds.find((s) => s.key === "hld:design-a-url-shortener:recall")!;
    expect(recall.url).toContain("hellointerview.com");
    expect(recall.hint).toContain("compare with");
  });
});

describe("Premium problems", () => {
  it("are written up in the app, never linked to leetcode.com", () => {
    for (const w of PREMIUM_WRITEUPS) {
      const seed = seeds.find((s) => s.key === `dsa:${w.slug}`);
      expect(seed, w.slug).toBeDefined();
      expect(seed!.url).toBe(`/problems/${w.slug}`);
      expect(seed!.title).toBe(w.title);
      expect(seed!.difficulty).toBe(w.difficulty);
      expect(w.statement.length && w.examples.length && w.signature).toBeTruthy();
    }
    expect(seeds.filter((s) => s.url?.startsWith("/problems/"))).toHaveLength(WRITEUPS.length);
  });
});

describe("Study write-ups", () => {
  it("are commute reading with a full worked solution, for problems not already on the desk list", () => {
    expect(new Set(WRITEUPS.map((w) => w.slug)).size).toBe(WRITEUPS.length);
    for (const w of STUDY_WRITEUPS) {
      expect(seeds.some((s) => s.key === `dsa:${w.slug}`), w.slug).toBe(false);
      const seed = seeds.find((s) => s.key === `dsa:study-${w.slug}`)!;
      expect(seed, w.slug).toMatchObject({ kind: "STUDY", mode: "COMMUTE", url: `/problems/${w.slug}`, priority: "CORE" });
      expect(w.idea && w.approach?.length && w.complexity && w.pitfalls?.length && w.solution && w.pattern, w.slug).toBeTruthy();
    }
  });
});

describe("JS exercises", () => {
  const AsyncFunction = (async () => {}).constructor as new (...args: string[]) => (...a: unknown[]) => Promise<void>;
  (globalThis as { sleep?: unknown }).sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it.each(JS_WRITEUPS.map((w) => [w.slug, w] as const))("%s: the solution passes its tests", async (_, w) => {
    expect(w.solution && w.tests).toBeTruthy();
    await new AsyncFunction("assert", `${w.solution}\n${w.tests}`)(assert);
  });

  it("are short weekday desk items that open the in-app write-up", () => {
    for (const w of JS_WRITEUPS) {
      const seed = seeds.find((s) => s.key === `webdev:${w.slug}`)!;
      expect(seed, w.slug).toMatchObject({ track: "WEBDEV", kind: "EXERCISE", mode: "DESK", url: `/problems/${w.slug}` });
      expect(seed.estMinutes).toBeLessThanOrEqual(30);
    }
  });
});

describe("WebDev guides", () => {
  const rows = JSON.parse(readFileSync("seed/webdev.json", "utf8")) as { title: string; cheatsheet?: string; guide?: string }[];

  it("have unique slugs and plain-text content", () => {
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    for (const g of GUIDES) {
      expect(g.sections.length, g.slug).toBeGreaterThan(0);
      // Prose is rendered as plain text, so no Markdown (code blocks may contain anything)
      const prose = [g.intro, ...g.sections.flatMap((s) => [...(s.paragraphs ?? []), ...(s.bullets ?? []), ...(s.qa ?? []).flatMap((q) => [q.q, ...q.a])])];
      for (const text of prose) expect(text, g.slug).not.toMatch(/\*\*|```|\]\(http/);
    }
  });

  it("follow their concept video the next day, and every cheat sheet is seeded", () => {
    for (const r of rows.filter((r) => r.cheatsheet)) {
      const sheet = seeds.find((s) => s.key === `webdev:guide-${r.cheatsheet}`);
      if (CHEATSHEETS.some((g) => g.slug === r.cheatsheet)) expect(sheet?.afterKey, r.cheatsheet).toBe(`webdev:${slugify(r.title)}`);
    }
    for (const g of CHEATSHEETS) expect(seeds.some((s) => s.key === `webdev:guide-${g.slug}`), g.slug).toBe(true);
  });

  it("chain each project's walkthrough parts, and the rehearsal waits for the last part", () => {
    for (const r of rows.filter((r) => r.guide)) {
      const parts = WALKTHROUGHS.filter((g) => walkthroughProject(g.slug) === r.guide).map((g) => `webdev:guide-${g.slug}`);
      parts.forEach((key, i) => expect(seeds.find((s) => s.key === key)?.afterKey).toBe(i ? parts[i - 1] : undefined));
      expect(seeds.find((s) => s.key === `webdev:${slugify(r.title)}`)?.afterKey).toBe(parts.at(-1));
    }
  });
});

describe("re-seeding", () => {
  const dsa = seeds.find((s) => s.track === "DSA")!;

  it("never overwrites backlog order, bonus/core or progress", () => {
    const update = seedUpdate(dsa);
    for (const field of ["order", "priority", "status", "completedOn", "key", "track"]) {
      expect(update, field).not.toHaveProperty(field);
    }
    expect(update.title).toBe(dsa.title);
  });

  it("keeps file order on an empty database", () => {
    const orders = newItemOrders(seeds, []);
    expect(orders.size).toBe(seeds.length);
    expect(orders.get(dsa.key)).toBe(dsa.order);
  });

  it("appends new items after the last existing one in their track", () => {
    const [a, b, c] = seeds.filter((s) => s.track === "DSA");
    const existing = [
      { key: b.key, track: "DSA", order: -50 },
      { key: c.key, track: "DSA", order: 900 },
    ];
    const orders = newItemOrders([a, b, c], existing);
    expect(orders.get(a.key)).toBe(910);
    expect(orders.has(b.key)).toBe(false);
    expect(orders.has(c.key)).toBe(false);
  });
});

/** Simulates a user who finishes everything Today shows, every day of the program. */
function simulate() {
  const items: (QueueItem & { priority: string })[] = seeds.map((s) => ({
    id: s.key,
    priority: s.priority ?? "CORE",
    track: s.track as Track,
    kind: s.kind,
    mode: s.mode as QueueItem["mode"],
    estMinutes: s.estMinutes,
    order: s.order,
    status: "TODO",
    completedOn: null,
    availableOn: s.availableOn ? fromDbDate(new Date(s.availableOn as Date)) : null,
    afterId: s.afterKey ?? null,
  }));
  const byId = new Map(items.map((i) => [i.id, i]));
  const reviews: QueueReview[] = [];
  const finished = new Map<Track, ISODate>();
  const days: { date: ISODate; commute: number; desk: number; deskPlanned: number; commutePlanned: number }[] = [];
  let n = 0;

  for (let d = 0; d < PROGRAM_WEEKS * 7; d++) {
    const date = addDays(PROGRAM_START, d);
    const today = buildToday({ date, startDate: PROGRAM_START, items, reviews });
    const mins = (part: "commute" | "desk") =>
      today[part].flatMap((s) => s.entries).reduce((m, e) => m + e.estMinutes, 0);
    // Fixed blocks (contest, retro, mock) take time too, though they have no entries
    const blocks = (part: "commute" | "desk") => today[part].filter((s) => s.block && !s.entries.length).reduce((m, s) => m + s.budget, 0);
    days.push({ date, commute: mins("commute"), desk: mins("desk"), deskPlanned: mins("desk") + blocks("desk"), commutePlanned: mins("commute") + blocks("commute") });

    for (const entry of [...today.commute, ...today.desk].flatMap((s) => s.entries)) {
      // Every third attempt needs a hint, to exercise re-solves
      const result: Result = ++n % 3 === 0 ? "HINTED" : "CLEAN";
      if (entry.type === "item") {
        const item = byId.get(entry.id)!;
        Object.assign(item, { status: "DONE", completedOn: date });
        const plan = planReviews({ track: item.track, kind: item.kind, result, confidence: 3, estMinutes: item.estMinutes });
        if (plan) {
          reviews.push({ id: `rv${n}`, itemId: item.id, track: item.track, mode: plan.mode, estMinutes: plan.estMinutes, dueOn: addDays(date, plan.gaps[0]), status: "PENDING", completedOn: null, ...{ gaps: plan.gaps, step: 0 } } as QueueReview);
        }
      } else {
        const r = reviews.find((x) => x.id === entry.id)! as QueueReview & { gaps: number[]; step: number };
        Object.assign(r, { status: "DONE", completedOn: date });
        const next = nextReview(r.gaps, r.step, isReviewSuccess(result, 3), date);
        if (next) reviews.push({ ...r, id: `rv${++n}`, status: "PENDING", completedOn: null, dueOn: next.dueOn, step: next.step } as QueueReview);
      }
    }
    for (const t of ["DSA", "HLD", "LLD", "WEBDEV", "CAREER"] as Track[]) {
      if (!finished.has(t) && items.filter((i) => i.track === t && i.priority !== "STRETCH").every((i) => i.status === "DONE")) {
        finished.set(t, date);
      }
    }
  }
  return { items, days, finished };
}

export function summarize() {
  const sim = simulate();
  const tracks = ["DSA", "HLD", "LLD", "WEBDEV", "CAREER"] as Track[];
  return {
    finished: Object.fromEntries(sim.finished),
    done: Object.fromEntries(tracks.map((t) => {
      const all = sim.items.filter((i) => i.track === t);
      const core = all.filter((i) => i.priority !== "STRETCH");
      return [t, `core ${core.filter((i) => i.status === "DONE").length}/${core.length}, all ${all.filter((i) => i.status === "DONE").length}/${all.length}`];
    })),
    avgDesk: Math.round(sim.days.reduce((n, d) => n + d.desk, 0) / sim.days.length),
    avgCommute: Math.round(sim.days.reduce((n, d) => n + d.commute, 0) / sim.days.length),
    weekly: Array.from({ length: 8 }, (_, w) => sim.days.slice(w * 7, w * 7 + 7).map((d) => `${d.commute}/${d.desk}`).join(" ")),
  };
}

describe("8-week simulation on the real syllabus", () => {
  const sim = simulate();

  it("never plans more than the available time", () => {
    for (const d of sim.days) {
      expect(d.commutePlanned, d.date).toBeLessThanOrEqual(180);
      expect(d.deskPlanned, d.date).toBeLessThanOrEqual(new Date(`${d.date}T00:00:00Z`).getUTCDay() === 0 ? 600 : 180);
    }
  });

  it("starts day 1 with diagnostics and a commute video list", () => {
    const t = buildToday({
      date: PROGRAM_START,
      startDate: PROGRAM_START,
      items: buildSeedItems().map((s) => ({
        id: s.key, track: s.track as Track, kind: s.kind, mode: s.mode as QueueItem["mode"], estMinutes: s.estMinutes,
        order: s.order, status: "TODO", completedOn: null, availableOn: null, afterId: s.afterKey ?? null,
      })),
      reviews: [],
    });
    expect(t.desk.find((s) => s.key === "dsa")!.entries.length).toBeGreaterThanOrEqual(3);
    expect(t.commute.find((s) => s.key === "watch")!.entries.length).toBeGreaterThanOrEqual(3);
  });

  it("uses most of the weekday desk time while backlogs last", () => {
    const firstMonth = sim.days.slice(0, 28).filter((d) => d.commute > 0 || d.desk < 200);
    const avg = firstMonth.reduce((n, d) => n + d.desk, 0) / firstMonth.length;
    expect(avg).toBeGreaterThanOrEqual(160);
  });

  it("finishes every CORE item in DSA, HLD, LLD and WebDev within the 8 weeks", () => {
    for (const t of ["DSA", "HLD", "LLD", "WEBDEV"] as Track[]) {
      expect(sim.finished.get(t), t).toBeDefined();
    }
  });
});
