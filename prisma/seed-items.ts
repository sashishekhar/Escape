import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Prisma } from "../generated/prisma/client";
import { addDays, toDbDate } from "../lib/dates";
import { PROGRAM_START } from "../lib/program";

const load = <T>(name: string): T[] => JSON.parse(readFileSync(join(process.cwd(), "seed", `${name}.json`), "utf8"));
const leetcode = (slug: string) => `https://leetcode.com/problems/${slug}/`;
const youtube = (query: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type Seed = Omit<Prisma.ItemUncheckedCreateInput, "afterId"> & { key: string; afterKey?: string };

const DSA_MINUTES = { EASY: 20, MEDIUM: 35, HARD: 50 } as const;

function dsaItems(): Seed[] {
  const rows = load<{ slug: string; title: string; difficulty: keyof typeof DSA_MINUTES; pattern: string; priority: "CORE" | "STRETCH"; diagnostic?: boolean }>("dsa");
  // Week-1 diagnostic problems (one per pattern) go first, then the rest in file order
  const ordered = [...rows.filter((r) => r.diagnostic), ...rows.filter((r) => !r.diagnostic)];
  return ordered.map((r, i) => ({
    key: `dsa:${r.slug}`,
    track: "DSA",
    kind: "PROBLEM",
    title: r.title,
    url: leetcode(r.slug),
    pattern: r.pattern,
    difficulty: r.difficulty,
    mode: "DESK",
    estMinutes: DSA_MINUTES[r.difficulty],
    priority: r.priority,
    order: i * 10,
    diagnostic: !!r.diagnostic,
    hint: r.diagnostic ? "Diagnostic: solve timed in C++, no hints. Log honestly." : null,
  }));
}

function hldItems(): Seed[] {
  const rows = load<{ title: string; topic: string; query: string; priority: "CORE" | "STRETCH" }>("hld");
  return rows.flatMap((r, i) => {
    const key = `hld:${slugify(r.title)}`;
    return [
      { key, track: "HLD", kind: "WATCH", title: `Watch: ${r.title}`, url: youtube(r.query), pattern: r.topic, mode: "COMMUTE", estMinutes: 45, priority: r.priority, order: i * 10 },
      {
        key: `${key}:recall`,
        afterKey: key,
        track: "HLD",
        kind: "RECALL",
        title: `Recall: ${r.title}`,
        url: youtube(r.query),
        pattern: r.topic,
        mode: "DESK",
        estMinutes: 30,
        priority: r.priority,
        order: i * 10 + 5,
        hint: "From memory on one page: requirements → core components → bottleneck → 2 tradeoffs. Then rewatch only what you missed.",
      },
    ] satisfies Seed[];
  });
}

function lldItems(): Seed[] {
  const rows = load<{ title: string; kind: "CONCEPT" | "PROBLEM"; query: string; priority: "CORE" | "STRETCH" }>("lld");
  return rows.flatMap((r, i): Seed[] => {
    const key = `lld:${slugify(r.title)}`;
    const base = { track: "LLD" as const, url: youtube(r.query), priority: r.priority, pattern: r.kind === "CONCEPT" ? "Concepts" : "Machine coding" };
    if (r.kind === "CONCEPT") {
      return [{ ...base, key, kind: "CONCEPT", title: r.title, mode: "COMMUTE", estMinutes: 40, order: i * 10 }];
    }
    return [
      { ...base, key, kind: "WATCH", title: `Watch: ${r.title}`, mode: "COMMUTE", estMinutes: 40, order: i * 10 },
      {
        ...base,
        key: `${key}:implement`,
        afterKey: key,
        kind: "IMPLEMENT",
        title: `Implement: ${r.title}`,
        mode: "DESK",
        estMinutes: 120,
        order: i * 10 + 5,
        hint: "Interview conditions: clarify requirements → entities → class diagram → working C++ code in ~90 min. Push to GitHub and link it in the note.",
      },
    ];
  });
}

function webdevItems(): Seed[] {
  const rows = load<{ title: string; kind: string; mode: "COMMUTE" | "DESK"; estMinutes?: number; query?: string; note?: string; priority: "CORE" | "STRETCH" }>("webdev");
  return rows.map((r, i) => ({
    key: `webdev:${slugify(r.title)}`,
    track: "WEBDEV",
    kind: r.kind,
    title: r.title,
    url: r.query ? youtube(r.query) : null,
    pattern: r.kind === "CONCEPT" ? "Fundamentals" : r.kind === "WALKTHROUGH" ? "Projects" : r.kind === "MOCK_WATCH" ? "Mock interviews" : "Hands-on",
    mode: r.mode,
    estMinutes: r.estMinutes ?? (r.kind === "MOCK_WATCH" ? 45 : 40),
    priority: r.priority,
    order: i * 10,
    hint: r.note ?? null,
  }));
}

function careerItems(): Seed[] {
  const rows = load<{ title: string; estMinutes: number; week: number; hint?: string }>("career");
  return rows.map((r, i) => ({
    key: `career:${slugify(r.title)}`,
    track: "CAREER",
    kind: "TASK",
    title: r.title,
    mode: "DESK",
    estMinutes: r.estMinutes,
    priority: "CORE",
    order: i * 10,
    availableOn: toDbDate(addDays(PROGRAM_START, (r.week - 1) * 7)),
    hint: r.hint ?? null,
  }));
}

/** All syllabus items in seed order: parents always precede their follow-ups. */
export function buildSeedItems(): Seed[] {
  return [...dsaItems(), ...hldItems(), ...lldItems(), ...webdevItems(), ...careerItems()];
}

/**
 * Fields a re-seed may refresh on an item that already exists: content only.
 * Backlog position, bonus/core and progress are your decisions, so `order`, `priority`,
 * `status` and `completedOn` are never touched once an item is in the database.
 */
export function seedUpdate(seed: Seed) {
  return {
    title: seed.title,
    url: seed.url ?? null,
    pattern: seed.pattern ?? null,
    difficulty: seed.difficulty ?? null,
    hint: seed.hint ?? null,
    estMinutes: seed.estMinutes,
    mode: seed.mode,
    diagnostic: seed.diagnostic ?? false,
    availableOn: seed.availableOn ?? null,
  };
}

/**
 * Backlog position for each seed that isn't in the database yet. On a fresh database seeds keep
 * their file order; in a track that already has items, new seeds are appended after the last one,
 * so a re-seed never drops them into the middle of an order you've rearranged.
 */
export function newItemOrders(seeds: Seed[], existing: { key: string; track: string; order: number }[]): Map<string, number> {
  const existingKeys = new Set(existing.map((i) => i.key));
  const last = new Map<string, number>();
  for (const i of existing) last.set(i.track, Math.max(last.get(i.track) ?? -Infinity, i.order));

  const orders = new Map<string, number>();
  for (const s of seeds) {
    if (existingKeys.has(s.key)) continue;
    const prev = last.get(s.track);
    if (prev === undefined) {
      orders.set(s.key, s.order);
      continue;
    }
    orders.set(s.key, prev + 10);
    last.set(s.track, prev + 10);
  }
  return orders;
}
