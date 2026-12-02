import { weekday, type ISODate } from "./dates";
import {
  DAILY_BUDGET,
  DSA_REVIEW_SHARE,
  FLASHCARD_CAP,
  PROGRAM_WEEKS,
  MAX_OPEN_FOLLOWUPS,
  isKeepWarm,
  phaseFor,
  programDay,
  programWeek,
  type Phase,
} from "./program";
import type { DayMode } from "./day-mode";
import { patternKey, rankDsa } from "./strength";
import { REVISE_KIND, type ItemStatus, type Mode, type Track } from "./types";

export interface QueueItem {
  id: string;
  track: Track;
  kind: string;
  mode: Mode;
  estMinutes: number;
  order: number;
  status: ItemStatus;
  completedOn: ISODate | null;
  availableOn: ISODate | null;
  afterId: string | null;
  /** DSA only: used to serve weak patterns first */
  pattern?: string | null;
  diagnostic?: boolean;
  /** Bonus items are served after core ones where order would otherwise mix them */
  priority?: "CORE" | "STRETCH";
}

export interface QueueReview {
  id: string;
  itemId: string;
  track: Track;
  mode: Mode;
  estMinutes: number;
  dueOn: ISODate;
  status: "PENDING" | "DONE";
  completedOn: ISODate | null;
  /** The item's latest result was FAILED or HINTED: the week-8 sweep pulls it forward */
  weak?: boolean;
}

export interface Entry {
  type: "item" | "review";
  id: string;
  estMinutes: number;
  done: boolean;
}

export interface StaticBlock {
  title: string;
  url?: string;
  note?: string;
}

export interface Section {
  key: string;
  title: string;
  budget: number;
  entries: Entry[];
  block?: StaticBlock;
}

export interface Today {
  date: ISODate;
  day: number;
  week: number;
  phase: Phase;
  dayType: "WEEKDAY" | "SUNDAY";
  dayMode: DayMode;
  /** Same as dayMode === "EASY" */
  lowEnergy: boolean;
  /** The whole day as one list, in order: flashcards, then tracks (one pool of time, no commute/desk slots) */
  sections: Section[];
}

const CONTEST: StaticBlock = {
  title: "LeetCode Weekly Contest (08:00 IST)",
  url: "https://leetcode.com/contest/",
  note: "Live and timed. Upsolve in the next block.",
};
const RETRO: StaticBlock = {
  title: "Weekly retro",
  note: "Check Progress, pick next week's weak patterns, reorder backlogs.",
};
const DAY_OFF: StaticBlock = {
  title: "Day off. Nothing planned.",
  note: "Rest counts. Everything waits at the front of its backlog for tomorrow, and this day doesn't drag your projections.",
};
const WARMUP: StaticBlock = {
  title: "Two problems you've solved cleanly, then stop",
  note: "Timed in C++, just to warm up: nothing to log. Then read your notes for the company in Jobs. Everything else waits.",
};
const MOCK: StaticBlock = {
  title: "Timed set: 2 mediums in 60 min",
  url: "/mock",
  note: "Solved problems you haven't seen for 2 weeks, titles hidden. Misses come back as rematches.",
};
const MOCK_MINUTES = 60;
const FREE_TIME: StaticBlock = {
  title: "Free time: watch a mock interview",
  url: "https://www.youtube.com/results?search_query=software+engineer+mock+interview",
  note: "Nothing else is unlocked yet. Watch a mock interview and note how candidates structure their answers.",
};

/**
 * Builds today's list from the backlogs (Features §2). Pure: no I/O.
 *
 * One pool of time per day (Mon–Sat 6 h, Sunday 12 h), split into per-track budgets. Within a track,
 * "doing" items (problems, recalls, builds: mode DESK) and "learning" items (videos, reading: mode
 * COMMUTE) take turns, so watching never runs far ahead of doing. `mode` no longer means a time slot
 * or a device.
 */
export function buildToday(args: {
  date: ISODate;
  startDate: ISODate;
  items: QueueItem[];
  reviews: QueueReview[];
  lowEnergy?: boolean;
  /** Overrides lowEnergy when set (roadmap-v1 §1.3) */
  dayMode?: DayMode;
  /** Pattern → strength 0–1 from solves before today (lib/strength.ts). Empty keeps backlog order. */
  dsaStrength?: Map<string, number>;
}): Today {
  const { date, startDate, items, reviews, dsaStrength = new Map<string, number>() } = args;
  const dayMode: DayMode = args.dayMode ?? (args.lowEnergy ? "EASY" : "NORMAL");
  const lowEnergy = dayMode === "EASY";
  const week = programWeek(date, startDate);
  const keepWarm = isKeepWarm(date, startDate);
  const phase: Phase = keepWarm ? "KEEP_WARM" : phaseFor(week);
  // Final week (roadmap-v1 §1.5): every FAILED/HINTED problem comes back as a rematch, due or not
  const sweep = !keepWarm && phase === "PERFORM" && week === PROGRAM_WEEKS;
  // Only while weak rematches are actually waiting do they get the whole DSA block
  const sweeping = sweep && reviews.some((r) => r.weak && r.status === "PENDING" && r.track === "DSA" && r.mode === "DESK");
  // Keep-warm Sundays are ordinary light days, not the 12-hour template
  const isSunday = weekday(date) === 0 && !keepWarm;
  const scale = (minutes: number) => (lowEnergy ? Math.round(minutes / 2) : minutes);

  const byId = new Map(items.map((i) => [i.id, i]));
  const used = new Set<string>();

  const doneToday = (i: QueueItem) => i.status === "DONE" && i.completedOn === date;
  const available = (i: QueueItem) => {
    if (i.status !== "TODO") return false;
    if (i.availableOn && i.availableOn > date) return false;
    if (!i.afterId) return true;
    const parent = byId.get(i.afterId);
    // A follow-up unlocks the day after its parent, so recall happens on a fresh day
    return !parent || (parent.status === "DONE" && !!parent.completedOn && parent.completedOn < date);
  };

  // Follow-ups (recall / implement / build) waiting per track gate how far ahead learning may run.
  // HLD and LLD gate new videos; AI gates all new reading (videos, articles, papers, guides).
  const newLearning = (i: QueueItem) => i.kind === "WATCH" || (i.track === "AI" && !i.afterId);
  const openFollowups = (track: Track) => items.filter((i) => i.track === track && i.afterId && available(i)).length;
  const watchBlocked = (track: Track) => {
    const max = MAX_OPEN_FOLLOWUPS[track as "HLD" | "LLD" | "AI"];
    return max !== undefined && openFollowups(track) >= max;
  };

  const candidates = (filter: (i: QueueItem) => boolean, rank: (xs: QueueItem[]) => QueueItem[] = sorted) => {
    const list = items.filter((i) => filter(i) && !used.has(i.id));
    return [...sorted(list.filter(doneToday)), ...rank(list.filter(available))];
  };
  // DSA: weakest patterns first (pinned problems, revisions and diagnostics still lead). A pattern's problems
  // wait until its revision block is done (or skipped): you relearn the pattern before solving it.
  const unrevised = new Set(items.filter((i) => i.kind === REVISE_KIND && i.status === "TODO").map((i) => patternKey(i.pattern)));

  /**
   * A track's two queues: doing (mode DESK) and learning (mode COMMUTE), core before bonus. They swap
   * who goes first every other day, so a short budget doesn't always go to practice, and a long lecture
   * (which may only run over as the first item) gets its day too.
   */
  const learnFirst = programDay(date, startDate) % 2 === 0;
  const queuesOf = (track: Track, sunday = false): { queues: QueueItem[][]; firstFit: boolean[] } => {
    const doing =
      track === "DSA"
        ? candidates((i) => i.track === "DSA" && i.mode === "DESK" && (i.kind === REVISE_KIND || !unrevised.has(patternKey(i.pattern))), (xs) => rankDsa(xs, dsaStrength))
        : track === "WEBDEV"
          ? sunday
            ? // Sunday's long block goes to long WebDev tasks first; short exercises fill what's left
              candidates((i) => i.track === "WEBDEV" && i.mode === "DESK", longFirst)
            : // Weekdays take short exercises; long tasks (rehearsals, machine coding, the take-home) wait for Sunday
              candidates((i) => i.track === "WEBDEV" && i.mode === "DESK" && (doneToday(i) || i.estMinutes <= WEEKDAY_WEBDEV_MAX))
          : candidates((i) => i.track === track && i.mode === "DESK");
    // Keep warm: no new lectures or reading, only practice and reviews
    const learning = keepWarm
      ? []
      : coreFirst(candidates((i) => i.track === track && i.mode === "COMMUTE" && (doneToday(i) || !newLearning(i) || !watchBlocked(track))));
    // First-fit applies to DSA problems and Sunday's WebDev tasks only (the doing queue)
    const fit = track === "DSA" || (track === "WEBDEV" && sunday);
    return learnFirst ? { queues: [learning, doing], firstFit: [false, fit] } : { queues: [doing, learning], firstFit: [fit, false] };
  };

  const reviewCandidates = (filter: (r: QueueReview) => boolean) => {
    const list = reviews.filter((r) => filter(r) && !used.has(r.id));
    const today = list.filter((r) => r.status === "DONE" && r.completedOn === date);
    const due = list
      .filter((r) => r.status === "PENDING" && (r.dueOn <= date || (sweep && r.weak && r.mode === "DESK")))
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    return [...today, ...due];
  };
  const flashcardReviews = () => reviewCandidates((r) => r.mode === "COMMUTE");
  const practiceReviewsOf = (track: Track) => reviewCandidates((r) => r.mode === "DESK" && r.track === track);

  const take = (entries: Entry[]) => {
    entries.forEach((e) => used.add(e.id));
    return entries;
  };
  const takeReviews = (list: QueueReview[], cap: number): Entry[] => {
    const entries: Entry[] = [];
    let spent = 0;
    for (const r of list) {
      if (spent + r.estMinutes > cap) continue;
      entries.push({ type: "review", id: r.id, estMinutes: r.estMinutes, done: r.status === "DONE" });
      spent += r.estMinutes;
    }
    return take(entries);
  };

  /**
   * One track's section: its due practice reviews first (up to `reviewCap`), then doing and learning
   * items taking turns until the budget is full. An empty section may take one item up to `oversize`
   * (at most 2× the budget and never past the day), so long items aren't starved; longer ones wait for Sunday.
   * DSA problems and Sunday's WebDev tasks are first-fit (one that doesn't fit is skipped and stays first
   * in line); elsewhere a long item blocks its queue, or shorter ones would keep jumping ahead of it.
   */
  const fillTrack = (track: Track, budget: number, oversize: number, reviewCap: number, sunday = false): Entry[] => {
    const reviewed = reviewCap > 0 ? takeReviews(practiceReviewsOf(track), reviewCap) : [];
    const max = reviewed.length ? 0 : Math.min(oversize, budget * 2);
    const q = queuesOf(track, sunday);
    const rest = budget > 0 ? fillTakingTurns(budget - sum(reviewed), max, q.queues, q.firstFit) : [];
    return [...reviewed, ...take(rest)];
  };

  const section = (key: string, title: string, budget: number, entries: Entry[], block?: StaticBlock): Section => ({
    key,
    title,
    budget,
    entries,
    block,
  });

  const base = { date, day: programDay(date, startDate), week, phase, dayMode, lowEnergy, dayType: weekday(date) === 0 ? ("SUNDAY" as const) : ("WEEKDAY" as const) };

  // Off: nothing planned; due flashcards stay available, marked optional
  if (dayMode === "OFF") {
    const cards = takeReviews(flashcardReviews(), FLASHCARD_CAP);
    return { ...base, sections: dropEmpty([section("rest", "Day off", 0, [], DAY_OFF), section("flashcards", "Optional flashcards", FLASHCARD_CAP, cards)]) };
  }
  // Interview: a short warm-up only (the problems come from getTodayView); the pipeline block shows the interview
  if (dayMode === "INTERVIEW") {
    return { ...base, sections: [section("warmup", "Interview warm-up", 30, [], WARMUP)] };
  }

  /** Time nobody used goes to the tracks that still have work, in this order; returns what's still left. */
  const spread = (spare: number, entriesByTrack: Map<Track, Entry[]>, sunday = false) => {
    for (const track of SPARE_ORDER) {
      if (spare < 10) break;
      const q = queuesOf(track, sunday);
      const extra = take(fillTakingTurns(spare, 0, q.queues, q.firstFit));
      entriesByTrack.get(track)?.push(...extra);
      spare -= sum(extra);
    }
    return spare;
  };

  if (isSunday) {
    // Fixed blocks first. A block may take one oversized task only while DSA upsolving and review
    // catch-up can still give up that much time, so two long tasks can't overrun the day.
    let slack = scale(SUNDAY.DSA) + scale(SUNDAY.CATCH_UP);
    const block = (track: Track, budget: number, reviewCap = 0, oversize = budget * 2) => {
      const entries = fillTrack(track, budget, Math.min(oversize, budget + slack), reviewCap, true);
      slack -= Math.max(0, sum(entries) - budget);
      return entries;
    };
    const lld = block("LLD", scale(SUNDAY.LLD), scale(30));
    const hld = block("HLD", scale(SUNDAY.HLD), scale(30));
    const webdev = block("WEBDEV", scale(SUNDAY.WEBDEV), 0, scale(180));
    const ai = block("AI", scale(SUNDAY.AI));
    const career = block("CAREER", scale(SUNDAY.CAREER));
    const blocks: [number, Entry[]][] = [[scale(SUNDAY.LLD), lld], [scale(SUNDAY.HLD), hld], [scale(SUNDAY.WEBDEV), webdev], [scale(SUNDAY.AI), ai], [scale(SUNDAY.CAREER), career]];
    const spare = blocks.reduce((n, [budget, entries]) => n + unused(budget, entries), 0);
    // Oversized tasks are paid for out of DSA upsolving, then review catch-up
    let over = blocks.reduce((n, [budget, entries]) => n + Math.max(0, sum(entries) - budget), 0);
    const dsaBudget = Math.max(0, scale(SUNDAY.DSA) + spare - over);
    over = Math.max(0, over - scale(SUNDAY.DSA) - spare);
    const upsolve = fillTrack("DSA", dsaBudget, 0, Math.min(scale(60), dsaBudget), true);
    const catchUpBudget = Math.max(0, scale(SUNDAY.CATCH_UP) - over);
    const catchUp = takeReviews(reviewCandidates(() => true), catchUpBudget);
    // Whatever DSA couldn't use goes to the other tracks
    const byTrack = new Map<Track, Entry[]>([["DSA", upsolve], ["LLD", lld], ["HLD", hld], ["WEBDEV", webdev], ["AI", ai], ["CAREER", career]]);
    spread(dsaBudget - sum(upsolve), byTrack, true);

    return {
      ...base,
      sections: dropEmpty([
        section("contest", "Contest", SUNDAY.CONTEST, [], CONTEST),
        section("upsolve", "Upsolve + DSA", dsaBudget, upsolve),
        section("lld", "LLD machine coding", scale(SUNDAY.LLD), lld),
        section("hld", "HLD mock design", scale(SUNDAY.HLD), hld),
        section("webdev", "WebDev", scale(SUNDAY.WEBDEV), webdev),
        section("ai", "AI engineering", scale(SUNDAY.AI), ai),
        section("reviews", "Review catch-up", catchUpBudget, catchUp),
        section("career", "Career", scale(SUNDAY.CAREER), career),
        section("retro", "Retro", SUNDAY.RETRO, [], RETRO),
      ]),
    };
  }

  // Weekday (and every keep-warm day): one pool, per-track budgets
  const b = DAILY_BUDGET[phase];
  const dayTotal = scale(Object.values(b).reduce((n, m) => n + m, 0));
  // Due flashcards lead the day (Features §2: reviews first)
  const flashcards = takeReviews(flashcardReviews(), scale(b.CARDS));
  // First Perform week (before the final-week sweep): a timed set on Mon/Wed/Fri comes out of the DSA time
  // (roadmap-v1 §1.4). Three a week, not daily: the program simulation shows daily sets leave DSA core unfinished.
  const mockDay = phase === "PERFORM" && !sweep && [1, 3, 5].includes(weekday(date));
  const mockBudget = mockDay ? scale(MOCK_MINUTES) : 0;

  // The smaller tracks first, each within its budget; DSA gets the rest of the day (what they leave, or
  // minus what an oversized item took). An oversized item may only use time DSA can give up.
  let room = dayTotal - sum(flashcards) - mockBudget;
  const byTrack = new Map<Track, Entry[]>();
  for (const track of ["HLD", "LLD", "WEBDEV", "AI", "CAREER"] as const) {
    const budget = Math.min(scale(b[track]), room);
    const later = (["HLD", "LLD", "WEBDEV", "AI", "CAREER"] as const).slice((["HLD", "LLD", "WEBDEV", "AI", "CAREER"] as const).indexOf(track) + 1);
    const reserved = later.reduce((n, t) => n + scale(b[t]), 0);
    const oversize = track === "WEBDEV" ? WEEKDAY_WEBDEV_MAX : room - reserved;
    const entries = fillTrack(track, budget, oversize, track === "HLD" || track === "LLD" ? Math.round(budget / 3) : 0);
    byTrack.set(track, entries);
    room -= sum(entries);
  }
  const dsaBudget = Math.max(0, room);
  const dsa = fillTrack("DSA", dsaBudget, 0, Math.round(dsaBudget * (sweeping ? 1 : DSA_REVIEW_SHARE)));
  byTrack.set("DSA", dsa);
  // Keep warm is a deliberately light day: no extra work for its unused time
  const spare = keepWarm ? 0 : spread(dsaBudget - sum(dsa), byTrack);

  const track = (key: string, title: string, t: Track) => section(key, title, t === "DSA" ? dsaBudget : scale(b[t as keyof typeof b]), byTrack.get(t) ?? []);
  return {
    ...base,
    sections: dropEmpty([
      section("flashcards", "Review flashcards", scale(b.CARDS), flashcards),
      ...(mockDay ? [section("mock", "Mock interview", mockBudget, [], MOCK)] : []),
      track("dsa", "DSA", "DSA"),
      track("hld", "HLD", "HLD"),
      track("lld", "LLD", "LLD"),
      track("webdev", "WebDev", "WEBDEV"),
      track("ai", "AI engineering", "AI"),
      track("career", "Career", "CAREER"),
      ...(spare >= 20 ? [section("free", "Free time", spare, [], FREE_TIME)] : []),
    ]),
  };
}

/**
 * Sunday template, 12 h (Features §6): contest, DSA upsolving, LLD machine coding, HLD mock design,
 * WebDev, AI engineering, review catch-up, career and the retro.
 */
const SUNDAY = { CONTEST: 90, DSA: 90, LLD: 120, HLD: 90, WEBDEV: 90, AI: 90, CATCH_UP: 60, CAREER: 60, RETRO: 30 };

/** Where unused time goes once DSA has had its turn (DSA itself gets it first). */
const SPARE_ORDER: Track[] = ["DSA", "WEBDEV", "LLD", "AI", "HLD"];

/** Core items before bonus ones, each group in backlog order (stable). */
function coreFirst(xs: QueueItem[]): QueueItem[] {
  return [...xs].sort((a, b) => Number(a.priority === "STRETCH" && a.status !== "DONE") - Number(b.priority === "STRETCH" && b.status !== "DONE"));
}

/** Longest WebDev item a weekday slot takes: longer ones wait for Sunday's block */
const WEEKDAY_WEBDEV_MAX = 45;

/** Items too long for a weekday slot (> 30 min) first, core before bonus, each group in backlog order */
function longFirst(xs: QueueItem[]): QueueItem[] {
  const bonus = (i: QueueItem) => Number(i.priority === "STRETCH");
  return sorted(xs).sort((a, b) => Number(b.estMinutes > WEEKDAY_WEBDEV_MAX) - Number(a.estMinutes > WEEKDAY_WEBDEV_MAX) || bonus(a) - bonus(b));
}

function sorted(xs: QueueItem[]): QueueItem[] {
  return xs.sort((a, b) => a.order - b.order);
}

function unused(budget: number, entries: Entry[]): number {
  return Math.max(0, budget - sum(entries));
}

function sum(entries: Entry[]): number {
  return entries.reduce((n, e) => n + e.estMinutes, 0);
}

function dropEmpty(sections: Section[]): Section[] {
  return sections.filter((s) => s.block || s.entries.length > 0);
}

/**
 * A track's queues (doing, learning) take turns, one item each, in backlog order. An item that doesn't
 * fit holds back only its own queue for the day (later ones never jump ahead of it), so one long video
 * can't block the track's practice. The first item may run past `budget` up to `max`.
 */
function fillTakingTurns(budget: number, max: number, queues: QueueItem[][], firstFit: boolean[] = []): Entry[] {
  const entries: Entry[] = [];
  let spent = 0;
  const heads = queues.map(() => 0);
  const blocked = queues.map(() => false);
  for (let progress = true; progress; ) {
    progress = false;
    queues.forEach((q, t) => {
      if (blocked[t] || heads[t] >= q.length) return;
      const i = q[heads[t]];
      const fits = spent + i.estMinutes <= budget || (entries.length === 0 && i.estMinutes <= max);
      if (!fits) {
        // First-fit queues: skip it and try the next; it's still first in line tomorrow
        if (firstFit[t]) {
          heads[t]++;
          progress = true;
        } else blocked[t] = true;
        return;
      }
      entries.push({ type: "item", id: i.id, estMinutes: i.estMinutes, done: i.status === "DONE" });
      spent += i.estMinutes;
      heads[t]++;
      progress = true;
    });
  }
  return entries;
}
