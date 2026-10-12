import { weekday, type ISODate } from "./dates";
import {
  COMMUTE_MINUTES,
  DSA_REVIEW_SHARE,
  FLASHCARD_CAP,
  PROGRAM_WEEKS,
  MAX_OPEN_FOLLOWUPS,
  WEEKDAY_DESK,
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
  commute: Section[];
  desk: Section[];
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
const FREE_LISTENING: StaticBlock = {
  title: "Free listening: mock interviews",
  url: "https://www.youtube.com/results?search_query=software+engineer+mock+interview",
  note: "Nothing new is unlocked yet. Watch a mock interview and note how candidates structure answers.",
};

/** Builds today's commute + desk lists from the backlogs (Features §2). Pure: no I/O. */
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
  // Week 8 (roadmap-v1 §1.5): every FAILED/HINTED problem comes back as a rematch, due or not
  const sweep = !keepWarm && phase === "PERFORM" && week === PROGRAM_WEEKS;
  // Only while weak rematches are actually waiting do they get the whole DSA block
  const sweeping = sweep && reviews.some((r) => r.weak && r.status === "PENDING" && r.track === "DSA" && r.mode === "DESK");
  // Keep-warm Sundays are ordinary light days, not the 10-hour template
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

  // Follow-ups (recall / implement) waiting per track gate how far ahead videos may run
  const openFollowups = (track: Track) => items.filter((i) => i.track === track && i.afterId && available(i)).length;
  const watchBlocked = (track: Track) => {
    const max = MAX_OPEN_FOLLOWUPS[track as "HLD" | "LLD"];
    return max !== undefined && openFollowups(track) >= max;
  };

  const candidates = (filter: (i: QueueItem) => boolean, rank: (xs: QueueItem[]) => QueueItem[] = sorted) => {
    const list = items.filter((i) => filter(i) && !used.has(i.id));
    return [...sorted(list.filter(doneToday)), ...rank(list.filter(available))];
  };
  // DSA: weakest patterns first (pinned problems, revisions and diagnostics still lead). A pattern's problems
  // wait until its revision block is done (or skipped): you relearn the pattern before solving it.
  const unrevised = new Set(items.filter((i) => i.kind === REVISE_KIND && i.status === "TODO").map((i) => patternKey(i.pattern)));
  const dsaCandidates = () =>
    candidates((i) => deskOf("DSA")(i) && (i.kind === REVISE_KIND || !unrevised.has(patternKey(i.pattern))), (xs) => rankDsa(xs, dsaStrength));

  const reviewCandidates = (filter: (r: QueueReview) => boolean) => {
    const list = reviews.filter((r) => filter(r) && !used.has(r.id));
    const today = list.filter((r) => r.status === "DONE" && r.completedOn === date);
    const due = list
      .filter((r) => r.status === "PENDING" && (r.dueOn <= date || (sweep && r.weak && r.mode === "DESK")))
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    return [...today, ...due];
  };

  /**
   * Reviews first (up to reviewCap), then items in order until the budget is full.
   * An empty section still takes its first item when it's at most 2× the budget (and within
   * `oversizeCap`, the room left in the day), so long items aren't starved; larger ones wait for Sunday.
   */
  const fill = (
    budget: number,
    itemList: QueueItem[],
    reviewList: QueueReview[] = [],
    reviewCap = 0,
    oversizeCap = budget * 2,
    /**
     * Keep going past an item that doesn't fit and take later ones that do (DSA only: problems are
     * 20–50 min, and the skipped one is still first in line tomorrow). Elsewhere a long item
     * (a 2-hour implement) must block, or shorter items would keep jumping ahead of it.
     */
    firstFit = false
  ): Entry[] => {
    const entries: Entry[] = [];
    let spent = 0;
    for (const r of reviewList) {
      if (spent + r.estMinutes > reviewCap) continue;
      entries.push({ type: "review", id: r.id, estMinutes: r.estMinutes, done: r.status === "DONE" });
      spent += r.estMinutes;
    }
    for (const i of itemList) {
      if (spent + i.estMinutes <= budget) {
        entries.push({ type: "item", id: i.id, estMinutes: i.estMinutes, done: i.status === "DONE" });
        spent += i.estMinutes;
        continue;
      }
      if (entries.length === 0 && budget > 0 && i.estMinutes <= Math.min(budget * 2, oversizeCap)) {
        entries.push({ type: "item", id: i.id, estMinutes: i.estMinutes, done: i.status === "DONE" });
        break;
      }
      if (!firstFit) break;
    }
    entries.forEach((e) => used.add(e.id));
    return entries;
  };

  const section = (key: string, title: string, budget: number, entries: Entry[], block?: StaticBlock): Section => ({
    key,
    title,
    budget,
    entries,
    block,
  });

  const deskOf = (track: Track) => (i: QueueItem) => i.track === track && i.mode === "DESK";
  const deskReviewsOf = (...tracks: Track[]) => (r: QueueReview) => r.mode === "DESK" && tracks.includes(r.track);

  const base = { date, day: programDay(date, startDate), week, phase, dayMode, lowEnergy, dayType: weekday(date) === 0 ? ("SUNDAY" as const) : ("WEEKDAY" as const) };

  // Off: nothing planned; due flashcards stay available on the commute, marked optional
  if (dayMode === "OFF") {
    const cards = fill(0, [], reviewCandidates((r) => r.mode === "COMMUTE"), FLASHCARD_CAP);
    return {
      ...base,
      commute: dropEmpty([section("flashcards", "Optional flashcards", FLASHCARD_CAP, cards)]),
      desk: [section("rest", "Day off", 0, [], DAY_OFF)],
    };
  }
  // Interview: a short warm-up only (the problems come from getTodayView); the pipeline block shows the interview
  if (dayMode === "INTERVIEW") {
    return { ...base, commute: [], desk: [section("warmup", "Interview warm-up", 30, [], WARMUP)] };
  }

  if (isSunday) {
    // Fill the other blocks first; whatever they leave unused goes to DSA
    const lld = fill(scale(120), candidates(deskOf("LLD")), reviewCandidates(deskReviewsOf("LLD")), scale(30));
    const hld = fill(scale(90), candidates(deskOf("HLD")));
    // Sunday's long block goes to long WebDev tasks first; short exercises fill what's left
    const webdev = fill(scale(90), candidates(deskOf("WEBDEV"), longFirst), [], 0, scale(180), true);
    const career = fill(scale(60), candidates(deskOf("CAREER")));
    const blocks: [number, Entry[]][] = [[scale(120), lld], [scale(90), hld], [scale(90), webdev], [scale(60), career]];
    const spare = blocks.reduce((n, [budget, entries]) => n + unused(budget, entries), 0);
    // A block that takes an oversized task (the 3-hour take-home in a 90-minute slot) pays for it out of
    // DSA upsolving, then review catch-up, so the day still fits in the Sunday total
    let over = blocks.reduce((n, [budget, entries]) => n + Math.max(0, sum(entries) - budget), 0);
    const upsolveBudget = Math.max(0, scale(60) + spare - over);
    over = Math.max(0, over - scale(60) - spare);
    const upsolve = fill(upsolveBudget, dsaCandidates(), reviewCandidates(deskReviewsOf("DSA")), Math.min(scale(60), upsolveBudget));
    const catchUpBudget = Math.max(0, scale(60) - over);
    const catchUp = fill(0, [], reviewCandidates(() => true), catchUpBudget);

    const desk: Section[] = [
      section("contest", "Contest", 90, [], CONTEST),
      section("upsolve", "Upsolve + DSA", upsolveBudget, upsolve),
      section("lld", "LLD machine coding", scale(120), lld),
      section("hld", "HLD mock design", scale(90), hld),
      section("webdev", "WebDev", scale(90), webdev),
      section("reviews", "Review catch-up", catchUpBudget, catchUp),
      section("career", "Career", scale(60), career),
      section("retro", "Retro", 30, [], RETRO),
    ];
    return { ...base, commute: [], desk: dropEmpty(desk) };
  }

  // Weekday: commute (mobile) first
  const commuteBudget = scale(COMMUTE_MINUTES);
  const flashcards = fill(0, [], reviewCandidates((r) => r.mode === "COMMUTE"), Math.min(FLASHCARD_CAP, commuteBudget));
  const flashMinutes = sum(flashcards);
  // Tracks take turns, starting with a different one each day
  const commuteTracks = (["HLD", "DSA", "WEBDEV", "LLD"] as Track[]).map((_, k, all) => all[(k + Math.max(0, programDay(date, startDate) - 1)) % all.length]);
  const queues = commuteTracks.map((t) =>
    candidates((i) => i.track === t && i.mode === "COMMUTE" && (doneToday(i) || i.kind !== "WATCH" || !watchBlocked(t)))
  );
  // Keep warm: no new lectures, the commute is for flashcards only.
  // Core items from every track first; bonus ones only get what's left
  const isBonus = (i: QueueItem) => i.priority === "STRETCH" && !doneToday(i);
  const coreTurns = keepWarm ? [] : fillTakingTurns(commuteBudget - flashMinutes, commuteBudget, queues.map((q) => q.filter((i) => !isBonus(i))));
  const bonusTurns = keepWarm ? [] : fillTakingTurns(commuteBudget - flashMinutes - sum(coreTurns), coreTurns.length ? 0 : commuteBudget, queues.map((q) => q.filter(isBonus)));
  const watching = [...coreTurns, ...bonusTurns];
  watching.forEach((e) => used.add(e.id));
  // A long video (real length × 1.5 can pass 2 hours) may be taken even when flashcards leave less room;
  // then the last flashcards wait a day so the commute never runs over.
  while (flashcards.length && sum(flashcards) + sum(watching) > commuteBudget) used.delete(flashcards.pop()!.id);
  const spare = keepWarm ? 0 : commuteBudget - sum(flashcards) - sum(watching);
  const commute = dropEmpty([
    section("flashcards", "Review flashcards", Math.min(FLASHCARD_CAP, commuteBudget), flashcards),
    section("watch", "Watch & learn", commuteBudget - sum(flashcards), watching),
    ...(spare >= 20 ? [section("free", "Free listening", spare, [], FREE_LISTENING)] : []),
  ]);

  // Desk (laptop). HLD leads Mon/Wed/Fri, LLD leads Tue/Thu/Sat.
  const b = WEEKDAY_DESK[phase];
  const hldFirst = [1, 3, 5].includes(weekday(date));
  const sdTracks: Track[] = hldFirst ? ["HLD", "LLD"] : ["LLD", "HLD"];
  const sdItems = [...candidates(deskOf(sdTracks[0])), ...candidates(deskOf(sdTracks[1]))];
  const sdBudget = scale(b.SD);
  const webdevBudget = scale(b.WEBDEV);
  const careerBudget = scale(b.CAREER);

  // Fill the smaller buckets first; DSA gets everything they don't use (or loses what they overflow).
  // After a long system-design item, WebDev and Career only get the room the day still has.
  // Week 7 (Perform, before the week-8 sweep): a timed set on Mon/Wed/Fri comes out of the DSA time
  // (roadmap-v1 §1.4). Three a week, not daily: the 8-week simulation shows daily sets leave DSA core unfinished.
  const mockDay = phase === "PERFORM" && !sweep && [1, 3, 5].includes(weekday(date));
  const mockBudget = mockDay ? scale(MOCK_MINUTES) : 0;
  const deskTotal = scale(b.DSA + b.SD + b.WEBDEV + b.CAREER);
  const sd = fill(sdBudget, sdItems, reviewCandidates(deskReviewsOf("HLD", "LLD")), Math.round(sdBudget / 3));
  let room = deskTotal - mockBudget - sum(sd);
  // First-fit: the weekday slot takes a short JS exercise and leaves long WebDev tasks (walkthrough
  // rehearsals, machine coding, the take-home) to Sunday's 90-minute block
  const webdev = fill(Math.min(webdevBudget, room), candidates(deskOf("WEBDEV")), [], 0, Math.min(WEEKDAY_WEBDEV_MAX, webdevBudget * 2, room - careerBudget), true);
  room -= sum(webdev);
  const career = fill(Math.min(careerBudget, room), candidates(deskOf("CAREER")), [], 0, Math.min(careerBudget * 2, room));
  const dsaBudget = Math.max(0, deskTotal - sum(sd) - sum(webdev) - sum(career) - mockBudget);
  // DSA gets what's left and no oversized extra: it's the last bucket, so anything more would overrun the day
  const dsa = fill(dsaBudget, dsaCandidates(), reviewCandidates(deskReviewsOf("DSA")), Math.round(dsaBudget * (sweeping ? 1 : DSA_REVIEW_SHARE)), dsaBudget, true);

  const desk = dropEmpty([
    ...(mockDay ? [section("mock", "Mock interview", mockBudget, [], MOCK)] : []),
    section("dsa", "DSA", dsaBudget, dsa),
    section("sd", hldFirst ? "System Design: HLD day" : "System Design: LLD day", sdBudget, sd),
    section("webdev", "WebDev", webdevBudget, webdev),
    section("career", "Career", careerBudget, career),
  ]);

  return { ...base, commute, desk };
}

/** Longest WebDev item a weekday slot takes: longer ones wait for Sunday's block */
const WEEKDAY_WEBDEV_MAX = 30;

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
 * Commute fill: tracks take turns, one item each, in backlog order. An item that doesn't fit holds back
 * only its own track for the day (later ones never jump ahead of it), so one long video can't block the
 * rest of the commute. The first item of the day may run past `budget` up to `max`: with the starting
 * track rotating daily, every track's long video gets a day where it goes first.
 */
function fillTakingTurns(budget: number, max: number, queues: QueueItem[][]): Entry[] {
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
        blocked[t] = true;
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
