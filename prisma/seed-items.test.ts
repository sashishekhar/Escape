import { describe, expect, it } from "vitest";
import { fromDbDate, type ISODate } from "../lib/dates";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { AI_GUIDES, CHEATSHEETS, GUIDES, REFRESHERS, WALKTHROUGHS, walkthroughProject } from "../lib/guides";
import { JS_WRITEUPS, PREMIUM_WRITEUPS, STUDY_WRITEUPS, WRITEUPS } from "../lib/problems";
import { PROGRAM_START } from "../lib/program";
import { buildToday, type QueueItem } from "../lib/queue";
import { planRoadmap } from "../lib/roadmap";
import type { Track } from "../lib/types";
import { buildSeedItems, isSeedKey, videoMinutes, newItemOrders, seedUpdate, staleSeedKeys, untouchedStaleKeys, type AiSection } from "./seed-items";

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

describe("plain re-seed pruning", () => {
  it("removes dropped syllabus items only if you never touched them", () => {
    const existing = [
      { key: seeds[0].key, status: "TODO", attempts: 0 },          // still in the syllabus
      { key: "webdev:guide-ai-engineering", status: "TODO", attempts: 0 }, // dropped, untouched
      { key: "dsa:old-done", status: "DONE", attempts: 1 },           // dropped, but you did it
      { key: "dsa:old-skipped", status: "SKIPPED", attempts: 0 },     // dropped, but you decided
      { key: "dsa:old-logged", status: "TODO", attempts: 1 },         // dropped, logged then undone
      { key: "custom:abc", status: "TODO", attempts: 0 },             // yours, never touched by the seed
    ];
    expect(untouchedStaleKeys(seeds, existing)).toEqual(["webdev:guide-ai-engineering"]);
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

  it("pins every video row to a specific video with its real length, at most half a weekday", () => {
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

describe("AI engineering syllabus (seed/ai.json)", () => {
  const sections = JSON.parse(readFileSync("seed/ai.json", "utf8")) as AiSection[];
  const ai = seeds.filter((x) => x.track === "AI").sort((a, b) => a.order - b.order);

  it("keeps your section order: each section's resources, then its guide, then its build", () => {
    expect(sections.map((x) => x.section)).toEqual([
      "LLM fundamentals", "Python backend", "Tool calling, structured output, streaming", "RAG", "Agents",
      "Evals", "Production", "DevOps", "AI coding tools",
    ]);
    // Items come in section order, and within a section: commute reading, the guide, then desk builds
    expect([...new Set(ai.map((x) => x.pattern))]).toEqual(sections.map((x) => x.section));
    for (const sec of sections) {
      const own = ai.filter((x) => x.pattern === sec.section);
      const kinds = own.map((x) => (x.kind === "BUILD" ? "B" : x.kind === "CHEATSHEET" ? "G" : "R")).join("");
      expect(kinds, sec.section).toMatch(/^R+GB+$/);
    }
  });

  it("chains each build: part 1 the day after the guide, every later part after the one before", () => {
    for (const sec of sections) {
      const own = ai.filter((x) => x.pattern === sec.section);
      const guide = own.find((x) => x.kind === "CHEATSHEET")!;
      const builds = own.filter((x) => x.kind === "BUILD");
      builds.forEach((b, i) => expect(b.afterKey, b.key).toBe(i ? builds[i - 1].key : guide.key));
      for (const b of builds) expect(b.estMinutes, b.key).toBeLessThanOrEqual(60); // fits the weekday AI slot
    }
  });

  it("pins videos by ID with their real length, and links every article and paper", () => {
    for (const r of sections.flatMap((x) => x.topics.flatMap((t) => t.resources))) {
      expect(r.by, r.title).toBeTruthy();
      if (r.type === "video") {
        expect(r.video, r.title).toMatch(/^[\w-]{11}$/);
        expect(r.seconds, r.title).toBeGreaterThan(120);
      } else {
        expect(r.url, r.title).toMatch(/^https:\/\//);
        expect(r.minutes, r.title).toBeGreaterThan(0);
      }
      if (r.type === "paper") expect(r.url, r.title).toMatch(/^https:\/\/arxiv\.org\/abs\/\d{4}\.\d{4,5}$/);
    }
  });

  it("gives every section an in-app guide with interview questions and links to go deeper", () => {
    expect(AI_GUIDES.map((g) => g.slug)).toEqual(sections.map((x) => x.guide));
    for (const g of AI_GUIDES) {
      expect(g.kind, g.slug).toBe("CHEATSHEET");
      expect(g.sections.flatMap((x) => x.qa ?? []).length, g.slug).toBeGreaterThanOrEqual(5);
      for (const l of g.sections.flatMap((x) => x.links ?? [])) expect(l.url, g.slug).toMatch(/^https:\/\//);
    }
  });

  it("replaced the old WebDev AI video and cheat sheet", () => {
    expect(seeds.some((x) => x.key === "webdev:guide-ai-engineering")).toBe(false);
    expect(seeds.some((x) => x.key.startsWith("webdev:ai-engineering"))).toBe(false);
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

/**
 * Simulates a user who finishes everything Today shows, every day from `from` to the program's last
 * day, starting with every syllabus item still open (lib/roadmap.ts plays the planner forward).
 */
function simulate(from: ISODate = PROGRAM_START) {
  const seeded: QueueItem[] = seeds.map((s) => ({
    id: s.key,
    priority: (s.priority ?? "CORE") as "CORE" | "STRETCH",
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
  // Every third attempt needs a hint, to exercise re-solves
  const { days, items, plannedOn } = planRoadmap({ items: seeded, startDate: PROGRAM_START, from, resultFor: (n) => (n % 3 === 0 ? "HINTED" : "CLEAN") });
  const finished = new Map<Track, ISODate>();
  for (const t of ["DSA", "HLD", "LLD", "WEBDEV", "AI", "CAREER"] as Track[]) {
    const core = items.filter((i) => i.track === t && i.priority !== "STRETCH");
    if (core.every((i) => plannedOn.has(i.id))) finished.set(t, core.map((i) => plannedOn.get(i.id)!).sort().at(-1)!);
  }
  return { items, days, finished };
}

export function summarize(from?: ISODate) {
  const sim = simulate(from);
  const tracks = ["DSA", "HLD", "LLD", "WEBDEV", "AI", "CAREER"] as Track[];
  return {
    finished: Object.fromEntries(sim.finished),
    done: Object.fromEntries(tracks.map((t) => {
      const all = sim.items.filter((i) => i.track === t);
      const core = all.filter((i) => i.priority !== "STRETCH");
      return [t, `core ${core.filter((i) => i.status === "DONE").length}/${core.length}, all ${all.filter((i) => i.status === "DONE").length}/${all.length}`];
    })),
    avgMinutes: Math.round(sim.days.reduce((n, d) => n + d.minutes, 0) / sim.days.length),
    weekly: Array.from({ length: Math.ceil(sim.days.length / 7) }, (_, w) => sim.days.slice(w * 7, w * 7 + 7).map((d) => d.minutes).join(" ")),
  };
}

describe("whole-program simulation on the real syllabus (from day 1)", () => {
  const sim = simulate();

  it("never plans more than the available time", () => {
    for (const d of sim.days) {
      expect(d.planned, d.date).toBeLessThanOrEqual(new Date(`${d.date}T00:00:00Z`).getUTCDay() === 0 ? 720 : 360);
    }
  });

  it("starts day 1 with diagnostics and videos in one list", () => {
    const t = buildToday({
      date: PROGRAM_START,
      startDate: PROGRAM_START,
      items: buildSeedItems().map((s) => ({
        id: s.key, track: s.track as Track, kind: s.kind, mode: s.mode as QueueItem["mode"], estMinutes: s.estMinutes,
        order: s.order, status: "TODO", completedOn: null, availableOn: null, afterId: s.afterKey ?? null,
      })),
      reviews: [],
    });
    expect(t.sections.find((x) => x.key === "dsa")!.entries.length).toBeGreaterThanOrEqual(3);
    const learning = t.sections.flatMap((x) => x.entries).filter((e) => seeds.find((x) => x.key === e.id)?.mode === "COMMUTE");
    expect(learning.length).toBeGreaterThanOrEqual(3);
  });

  it("uses most of each weekday's 6 hours while backlogs last", () => {
    const weekdays = sim.days.slice(0, 28).filter((d) => new Date(`${d.date}T00:00:00Z`).getUTCDay() !== 0);
    const avg = weekdays.reduce((n, d) => n + d.minutes, 0) / weekdays.length;
    expect(avg).toBeGreaterThanOrEqual(330);
  });

  it("finishes every CORE item in DSA, HLD, LLD, WebDev and AI by the last day", () => {
    for (const t of ["DSA", "HLD", "LLD", "WEBDEV", "AI"] as Track[]) {
      expect(sim.finished.get(t), t).toBeDefined();
    }
  });
});

/**
 * Worst case for the extension: restarting on 3 Dec as if nothing had been done (about 30 items were
 * done by then, so reality is a little ahead of this), on 6-hour weekdays and 12-hour Sundays.
 */
describe("restarting on 3 Dec with everything still open (the extension to 31 Jan)", () => {
  const sim = simulate("2026-12-03");
  const coreDone = (t: Track) => {
    const core = sim.items.filter((i) => i.track === t && i.priority !== "STRETCH");
    return core.filter((i) => i.status === "DONE").length / core.length;
  };

  it("plans within the day's time", () => {
    for (const d of sim.days) {
      expect(d.planned, d.date).toBeLessThanOrEqual(new Date(`${d.date}T00:00:00Z`).getUTCDay() === 0 ? 720 : 360);
    }
  });

  it("finishes DSA, HLD and AI core by 31 Jan, and at least 90% of LLD and WebDev core", () => {
    for (const t of ["DSA", "HLD", "AI"] as Track[]) expect(sim.finished.get(t), t).toBeDefined();
    expect(coreDone("LLD")).toBeGreaterThanOrEqual(0.9);
    expect(coreDone("WEBDEV")).toBeGreaterThanOrEqual(0.9);
  });
});
