import type { Prisma } from "../generated/prisma/client";
import aiJson from "../seed/ai.json";
import careerJson from "../seed/career.json";
import dsaJson from "../seed/dsa.json";
import hldJson from "../seed/hld.json";
import lldJson from "../seed/lld.json";
import striverJson from "../seed/striver.json";
import webdevJson from "../seed/webdev.json";
import { addDays, toDbDate } from "../lib/dates";
import { AI_GUIDES, CHEATSHEETS, REFRESHERS, WALKTHROUGHS, guidePath, walkthroughProject, type Guide } from "../lib/guides";
import { JS_WRITEUPS, STUDY_WRITEUPS, getWriteup, problemPath } from "../lib/problems";
import { BUILD_KIND, CHEATSHEET_KIND, EXERCISE_KIND, PAPER_KIND, PROBLEM_KIND, READ_KIND, REVISE_KIND, STUDY_KIND } from "../lib/types";
import { PROGRAM_START } from "../lib/program";

// Static imports, not fs reads: signup builds a workspace at request time, so the files must be bundled
const SEED_FILES = { ai: aiJson, career: careerJson, dsa: dsaJson, hld: hldJson, lld: lldJson, striver: striverJson, webdev: webdevJson };
const load = <T>(name: keyof typeof SEED_FILES): T[] => SEED_FILES[name] as unknown as T[];
const leetcode = (slug: string) => `https://leetcode.com/problems/${slug}/`;
const youtube = (query: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

/**
 * Video links: a specific video or playlist when its ID was verified against YouTube when it was added
 * (titles and channels checked, see seed/*.json `by`), otherwise a YouTube *search* so a link never breaks.
 * `seconds` is the video's real length, checked against YouTube with the ID.
 */
interface VideoSource {
  query: string;
  video?: string;
  playlist?: string;
  seconds?: number;
}

/** Time planned for a video: 1.5× its real length (pausing, rewinding, notes), in whole minutes */
export const VIDEO_PACE = 1.5;
export const videoMinutes = (seconds: number) => Math.ceil((seconds * VIDEO_PACE) / 60);
const watchMinutes = (r: { seconds?: number }, fallback: number) => (r.seconds ? videoMinutes(r.seconds) : fallback);
const watchUrl = ({ query, video, playlist }: VideoSource) =>
  video ? `https://www.youtube.com/watch?v=${video}` : playlist ? `https://www.youtube.com/playlist?list=${playlist}` : youtube(query);

/** "Gaurav Sen · also: …" line shown on the card, so you know what you're opening. */
const sourceHint = (by?: string, also?: string) => [by && `Video: ${by}`, also && `Also: ${also}`].filter(Boolean).join(". ") || null;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type Seed = Omit<Prisma.ItemUncheckedCreateInput, "afterId"> & { key: string; afterKey?: string };

const DSA_MINUTES = { EASY: 20, MEDIUM: 35, HARD: 50 } as const;

type DsaRow = { slug: string; title: string; difficulty: keyof typeof DSA_MINUTES; pattern: string; priority: "CORE" | "STRETCH"; diagnostic?: boolean };

/**
 * DSA desk order: for each pattern, its revision block (lib/guides.ts refresher) then its week-1
 * diagnostic; then every CORE problem; then bonus (STRETCH), each in file order. The planner also
 * holds a pattern's problems until its revision is done or skipped (lib/queue.ts).
 */
type StriverRow = { pattern: string; videos: { video: string; seconds: number; title: string; covers?: string; solves?: string[] }[] };

function dsaItems(): Seed[] {
  const rows = load<DsaRow>("dsa");
  // Problems Striver solves in a revision video: re-implemented from memory, never a diagnostic
  const solvedOnVideo = new Map(load<StriverRow>("striver").flatMap((r) => r.videos.flatMap((v) => (v.solves ?? []).map((s) => [s, v.title] as const))));
  const revision = (pattern: string) => REFRESHERS.find((g) => g.pattern === pattern);
  const ordered: (DsaRow | Guide)[] = [
    ...rows.filter((r) => r.diagnostic).flatMap((r) => [revision(r.pattern), r].filter((x): x is DsaRow | Guide => !!x)),
    ...rows.filter((r) => !r.diagnostic && r.priority === "CORE"),
    ...rows.filter((r) => !r.diagnostic && r.priority !== "CORE"),
  ];
  return ordered.map((x, i) => ("sections" in x ? reviseItem(x, i * 10) : problemItem(x, i * 10, solvedOnVideo.get(x.slug))));
}

function reviseItem(g: Guide, order: number): Seed {
  return {
    key: `dsa:revise-${g.slug}`,
    track: "DSA",
    kind: REVISE_KIND,
    title: g.title,
    url: guidePath(g.slug),
    pattern: g.pattern ?? null,
    mode: "DESK",
    estMinutes: g.deskMinutes ?? 25,
    priority: "CORE",
    order,
    hint: "Before this pattern's problems (they unlock when this is done): watch its Striver videos on the commute, then here re-type each template from memory, compile, compare, and do the self-test.",
  };
}

function problemItem(r: DsaRow, order: number, video?: string): Seed {
  return {
    key: `dsa:${r.slug}`,
    track: "DSA",
    kind: PROBLEM_KIND,
    title: r.title,
    // Premium problems are written up in the app: no subscription needed
    url: getWriteup(r.slug) ? problemPath(r.slug) : leetcode(r.slug),
    pattern: r.pattern,
    difficulty: r.difficulty,
    mode: "DESK",
    estMinutes: DSA_MINUTES[r.difficulty],
    priority: r.priority,
    order,
    diagnostic: !!r.diagnostic,
    hint: r.diagnostic
      ? `Diagnostic: solve timed in C++, no hints. Log honestly.${video ? " (You saw it in the revision video: code it from memory, don't rewatch.)" : ""}`
      : video
        ? `Striver solves this in your revision video (${video}): re-implement it from memory, timed. Don't rewatch first.`
        : getWriteup(r.slug)
        ? "LeetCode Premium: the problem is written up here (Read). Code it in your own editor and test with its examples."
        : null,
  };
}

/**
 * Striver's videos for each pattern (seed/striver.json), on the commute: they rebuild the ideas before
 * the desk revision block. Ordered by pattern, after the desk problems and before the study write-ups.
 */
function striverItems(): Seed[] {
  const rows = load<StriverRow>("striver");
  const first = load<unknown>("dsa").length + REFRESHERS.length;
  return rows.flatMap((r) => r.videos.map((v) => ({ ...v, pattern: r.pattern }))).map((v, i) => ({
    key: `dsa:video-${v.video}`,
    track: "DSA",
    kind: "WATCH",
    title: `Striver: ${v.title}`,
    url: watchUrl({ query: v.title, video: v.video }),
    pattern: v.pattern,
    mode: "COMMUTE",
    estMinutes: videoMinutes(v.seconds),
    priority: "CORE",
    order: (first + i) * 10,
    hint: [`Video: take U forward (Striver), revising ${v.pattern}.`, v.covers].filter(Boolean).join(" "),
  }));
}

function hldItems(): Seed[] {
  const rows = load<VideoSource & { title: string; topic: string; priority: "CORE" | "STRETCH"; by?: string; also?: string; read?: string; readTitle?: string }>("hld");
  return rows.flatMap((r, i) => {
    const key = `hld:${slugify(r.title)}`;
    // Recall compares your one-page design against a written breakdown or a real engineering write-up when there is one
    const compare = r.read ? ` Then compare with: ${r.readTitle ?? "the linked article"}.` : " Then rewatch only what you missed.";
    return [
      { key, track: "HLD", kind: "WATCH", title: `Watch: ${r.title}`, url: watchUrl(r), pattern: r.topic, mode: "COMMUTE", estMinutes: watchMinutes(r, 45), priority: r.priority, order: i * 10, hint: sourceHint(r.by, r.also) },
      {
        key: `${key}:recall`,
        afterKey: key,
        track: "HLD",
        kind: "RECALL",
        title: `Recall: ${r.title}`,
        url: r.read ?? watchUrl(r),
        pattern: r.topic,
        mode: "DESK",
        estMinutes: 30,
        priority: r.priority,
        order: i * 10 + 5,
        hint: `From memory on one page: requirements → core components → bottleneck → 2 tradeoffs.${compare}`,
      },
    ] satisfies Seed[];
  });
}

function lldItems(): Seed[] {
  const all = load<VideoSource & { title: string; kind: "CONCEPT" | "PROBLEM"; priority: "CORE" | "STRETCH"; by?: string; note?: string }>("lld");
  // Course order (seed/lld.json follows Coder Army's course), core first, then bonus lectures in course order
  const rows = [...all.filter((r) => r.priority === "CORE"), ...all.filter((r) => r.priority !== "CORE")];
  return rows.flatMap((r, i): Seed[] => {
    const key = `lld:${slugify(r.title)}`;
    const base = { track: "LLD" as const, url: watchUrl(r), priority: r.priority, pattern: r.kind === "CONCEPT" ? "Concepts" : "Machine coding" };
    const watchHint = [sourceHint(r.by), r.note].filter(Boolean).join(". ") || null;
    if (r.kind === "CONCEPT") {
      return [{ ...base, key, kind: "CONCEPT", title: r.title, mode: "COMMUTE", estMinutes: watchMinutes(r, 40), order: i * 10, hint: watchHint }];
    }
    return [
      { ...base, key, kind: "WATCH", title: `Watch: ${r.title}`, mode: "COMMUTE", estMinutes: watchMinutes(r, 40), order: i * 10, hint: watchHint },
      {
        ...base,
        key: `${key}:implement`,
        afterKey: key,
        kind: "IMPLEMENT",
        title: `Implement: ${r.title}`,
        mode: "DESK",
        estMinutes: 120,
        order: i * 10 + 5,
        hint: `Interview conditions: clarify requirements → entities → class diagram → working C++ code in ~90 min. Push to GitHub and link it in the note.${r.note ? ` ${r.note}` : ""}`,
      },
    ];
  });
}

/**
 * Important problems with no practice time in the program: worked solutions to read
 * (lib/problems.ts). They come after the DSA problems and never enter the desk list.
 */
function studyItems(): Seed[] {
  const first = load<unknown>("dsa").length + REFRESHERS.length + load<{ videos: unknown[] }>("striver").flatMap((r) => r.videos).length;
  return STUDY_WRITEUPS.map((w, i) => ({
    key: `dsa:study-${w.slug}`,
    track: "DSA",
    kind: STUDY_KIND,
    title: `Study: ${w.title}`,
    url: problemPath(w.slug),
    pattern: w.pattern ?? null,
    difficulty: w.difficulty,
    mode: "COMMUTE",
    estMinutes: w.difficulty === "HARD" ? 15 : 10,
    priority: "CORE",
    order: (first + i) * 10,
    hint: "Worked solution: read the problem, think for 2 minutes, then the idea and the code. Log the key insight in one line.",
  }));
}

/**
 * WebDev, in seed order:
 * - each project's code walkthrough (lib/guides.ts), part by part on the commute, before the Sunday
 *   task of rehearsing that project's walkthrough out loud;
 * - each concept video, then its cheat sheet the next day (the cheat sheet is what flashcards revise);
 * - cheat sheets with no video;
 * - JS exercises (lib/problems.ts), short desk items for the weekday WebDev slot.
 */
function webdevItems(): Seed[] {
  const rows = load<
    Partial<VideoSource> & {
      title: string;
      kind: string;
      mode: "COMMUTE" | "DESK";
      estMinutes?: number;
      note?: string;
      priority: "CORE" | "STRETCH";
      /** Cheat sheet slug read the day after this video */
      cheatsheet?: string;
      by?: string;
      /** Walkthrough guide (slug without the part number) to read before this task */
      guide?: string;
    }
  >("webdev");
  const out: Seed[] = [];
  const push = (seed: Omit<Seed, "order">) => out.push({ ...seed, order: out.length * 10 });
  const guideItem = (g: Guide, afterKey?: string): Omit<Seed, "order"> => ({
    key: `webdev:guide-${g.slug}`,
    afterKey,
    track: "WEBDEV",
    kind: g.kind === "CHEATSHEET" ? CHEATSHEET_KIND : READ_KIND,
    title: g.title,
    url: guidePath(g.slug),
    pattern: g.kind === "CHEATSHEET" ? "Fundamentals" : "Projects",
    mode: "COMMUTE",
    estMinutes: g.minutes,
    priority: "CORE",
    hint:
      g.kind === "CHEATSHEET"
        ? "Answer each question out loud before you tap it open. Log the ones you missed in the note."
        : "Read it as if an interviewer will ask why. Log anything you couldn't have explained yourself.",
  });
  const usedSheets = new Set<string>();

  for (const r of rows) {
    const key = `webdev:${slugify(r.title)}`;
    let afterKey: string | undefined;
    if (r.guide) {
      // Parts unlock one a day, in order; the rehearsal waits for the last part
      for (const part of WALKTHROUGHS.filter((g) => walkthroughProject(g.slug) === r.guide)) {
        const item = guideItem(part, afterKey);
        push(item);
        afterKey = item.key;
      }
    }
    push({
      key,
      afterKey,
      track: "WEBDEV",
      kind: r.kind,
      title: r.title,
      url: r.query ? watchUrl({ ...r, query: r.query }) : null,
      pattern: r.kind === "CONCEPT" ? "Fundamentals" : r.kind === "WALKTHROUGH" ? "Projects" : r.kind === "MOCK_WATCH" ? "Mock interviews" : "Hands-on",
      mode: r.mode,
      estMinutes: watchMinutes(r, r.estMinutes ?? (r.kind === "MOCK_WATCH" ? 45 : 40)),
      priority: r.priority,
      hint: [r.by && `Video: ${r.by}.`, r.note].filter(Boolean).join(" ") || null,
    });
    const sheet = r.cheatsheet ? CHEATSHEETS.find((g) => g.slug === r.cheatsheet) : undefined;
    if (sheet) {
      push(guideItem(sheet, key));
      usedSheets.add(sheet.slug);
    }
  }
  for (const sheet of CHEATSHEETS.filter((g) => !usedSheets.has(g.slug))) push(guideItem(sheet));

  for (const w of JS_WRITEUPS) {
    push({
      key: `webdev:${w.slug}`,
      track: "WEBDEV",
      kind: EXERCISE_KIND,
      title: `JS: ${w.title}`,
      url: problemPath(w.slug),
      pattern: w.pattern ?? null,
      difficulty: w.difficulty,
      mode: "DESK",
      estMinutes: w.minutes ?? 20,
      priority: "CORE",
      hint: "Code it in your editor first and run the examples. Open the solution only after 15 minutes, or to compare.",
    });
  }
  return out;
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

/** One resource in seed/ai.json: a verified video, an article or docs page, or a research paper. */
export interface AiResource {
  type: "video" | "read" | "paper";
  title: string;
  /** video: YouTube ID, checked against the channel in `by` (seed/README.md) */
  video?: string;
  seconds?: number;
  /** read / paper: a link confirmed live */
  url?: string;
  minutes?: number;
  by: string;
  /** What to focus on */
  note?: string;
}

export interface AiSection {
  section: string;
  /** Slug of this section's in-app guide (seed/ai-guides.json) */
  guide: string;
  topics: { topic: string; resources: AiResource[] }[];
  /** Hands-on parts at the desk, in order; one project grows through every section */
  builds: { title: string; minutes: number; url: string; steps: string; done: string }[];
}

const AI_PREFIX = { video: "Watch", read: "Read", paper: "Paper" } as const;
const AI_KIND = { video: "WATCH", read: READ_KIND, paper: PAPER_KIND } as const;

/**
 * AI engineering (seed/ai.json), sections in your order. Each section: its resources on the commute,
 * topic by topic; then its guide (self-test, revised by flashcards); then its build at the desk. The
 * first build part unlocks the day after the guide is done, each later part the day after the one before.
 */
function aiItems(): Seed[] {
  const out: Seed[] = [];
  const push = (seed: Omit<Seed, "order">) => out.push({ ...seed, order: out.length * 10 });
  for (const s of load<AiSection>("ai")) {
    for (const { topic, resources } of s.topics) {
      for (const r of resources) {
        push({
          key: `ai:${slugify(r.title)}`,
          track: "AI",
          kind: AI_KIND[r.type],
          title: `${AI_PREFIX[r.type]}: ${r.title}`,
          url: r.video ? watchUrl({ query: r.title, video: r.video }) : r.url!,
          pattern: s.section,
          mode: "COMMUTE",
          estMinutes: r.type === "video" ? videoMinutes(r.seconds!) : r.minutes!,
          priority: "CORE",
          hint: [`${topic}.`, `${r.type === "paper" ? "Paper" : r.type === "video" ? "Video" : "By"}: ${r.by}.`, r.note].filter(Boolean).join(" "),
        });
      }
    }
    const guide = AI_GUIDES.find((g) => g.slug === s.guide)!;
    const guideKey = `ai:guide-${guide.slug}`;
    push({
      key: guideKey,
      track: "AI",
      kind: CHEATSHEET_KIND,
      title: guide.title,
      url: guidePath(guide.slug),
      pattern: s.section,
      mode: "COMMUTE",
      estMinutes: guide.minutes,
      priority: "CORE",
      hint: "This section's self-test. Answer each question out loud before you tap it open; log the ones you missed. The build unlocks tomorrow.",
    });
    let afterKey = guideKey;
    for (const b of s.builds) {
      const key = `ai:build-${slugify(b.title)}`;
      push({
        key,
        afterKey,
        track: "AI",
        kind: BUILD_KIND,
        title: `Build: ${b.title}`,
        url: b.url,
        pattern: s.section,
        mode: "DESK",
        estMinutes: b.minutes,
        priority: "CORE",
        hint: `${b.steps} Done when: ${b.done}`,
      });
      afterKey = key;
    }
  }
  return out;
}

/** All syllabus items in seed order: parents always precede their follow-ups. */
export function buildSeedItems(): Seed[] {
  return [...dsaItems(), ...striverItems(), ...studyItems(), ...hldItems(), ...lldItems(), ...webdevItems(), ...aiItems(), ...careerItems()];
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

/**
 * Keys the seed owns: syllabus items. Custom items (custom:), job applications (app:) and the generic
 * career tasks each account's plan dates for itself (career:generic:, lib/starter.ts) are not.
 */
export const isSeedKey = (key: string) => /^(dsa|hld|lld|webdev|ai|career):/.test(key) && !key.startsWith("career:generic:");

/**
 * SEED_SYNC (only before anything is logged): syllabus items in the database that the seed files no
 * longer list, so they can be removed and the backlogs match the curriculum exactly.
 */
export function staleSeedKeys(seeds: Pick<Seed, "key">[], existingKeys: string[]): string[] {
  const current = new Set(seeds.map((s) => s.key));
  return existingKeys.filter((k) => isSeedKey(k) && !current.has(k));
}

/**
 * A plain seed may remove a dropped syllabus item only if you never touched it: still open and nothing
 * logged on it. Anything you finished, skipped or logged stays (and is reported), so history is never lost.
 */
export function untouchedStaleKeys(
  seeds: Pick<Seed, "key">[],
  existing: { key: string; status: string; attempts: number }[]
): string[] {
  const stale = new Set(staleSeedKeys(seeds, existing.map((i) => i.key)));
  return existing.filter((i) => stale.has(i.key) && i.status === "TODO" && i.attempts === 0).map((i) => i.key);
}
