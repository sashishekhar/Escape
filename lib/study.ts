import type { ISODate } from "./dates";
import type { ItemStatus, Mode, Result, Track } from "./types";

/**
 * The Study section (Features §10): pick a track and work through its syllabus in any order. Pure.
 *
 * - Completion is shared with the auto-planned program: an item is done wherever it was finished.
 * - Everything else Study keeps to itself: its time, notes and flashcards (attempts and reviews with
 *   source STUDY). The plan's Journal, Stats and Cards never show them, and Study never shows the plan's.
 * - Free order: nothing is locked. A follow-up still says which item it follows; "Continue" points at
 *   the first open item in syllabus order.
 */

export interface StudyItemInput {
  id: string;
  track: Track;
  kind: string;
  title: string;
  url: string | null;
  pattern: string | null;
  difficulty: string | null;
  mode: Mode;
  estMinutes: number;
  order: number;
  priority: "CORE" | "STRETCH";
  status: ItemStatus;
  completedOn: ISODate | null;
  afterId: string | null;
  hint: string | null;
  diagnostic: boolean;
}

export interface StudyAttemptInput {
  itemId: string;
  reviewId: string | null;
  source: "PLAN" | "STUDY";
  doneOn: ISODate;
  minutes: number;
  result: Result;
  note: string | null;
}

export interface StudyReviewInput {
  id: string;
  itemId: string;
  source: "PLAN" | "STUDY";
  status: "PENDING" | "DONE";
  mode: Mode;
  dueOn: ISODate;
  step: number;
  total: number;
  estMinutes: number;
}

export interface StudyRow extends StudyItemInput {
  done: boolean;
  /** Where it was finished: the plan (Today, Library) or here */
  doneVia: "PLAN" | "STUDY" | null;
  /** Finished here today: can be undone */
  undoable: boolean;
  /** Title of the item this one follows (shown, never enforced) */
  follows: string | null;
  /** Latest note written in Study */
  lastNote: string | null;
  lastResult: Result | null;
}

export interface StudyGroup {
  name: string;
  rows: StudyRow[];
  done: number;
}

export interface StudyRematch {
  reviewId: string;
  item: StudyRow;
  step: number;
  total: number;
  estMinutes: number;
}

export interface StudyTrack {
  track: Track;
  groups: StudyGroup[];
  /** First open item, core before bonus, in syllabus order */
  continueId: string | null;
  done: number;
  total: number;
  /** Minutes logged in Study on this track: all time, and today */
  minutes: number;
  minutesToday: number;
  doneToday: number;
  /** Study flashcards due in this track (answered on /study/cards) */
  cardsDue: number;
  /** Study rematches (timed re-solves) due in this track, answered here */
  rematches: StudyRematch[];
}

/** DSA patterns read best as: watch the videos, revise, solve, then the worked solutions. */
const DSA_KIND_RANK: Record<string, number> = { WATCH: 0, REVISE: 1, PROBLEM: 2, STUDY: 3 };

const groupName = (i: StudyItemInput) => i.pattern || (i.track === "CAREER" ? "Tasks" : "Other");

export function buildStudyTrack(args: {
  track: Track;
  date: ISODate;
  items: StudyItemInput[];
  attempts: StudyAttemptInput[];
  reviews: StudyReviewInput[];
}): StudyTrack {
  const { track, date } = args;
  const items = args.items.filter((i) => i.track === track);
  const titleOf = new Map(args.items.map((i) => [i.id, i.title]));
  const ids = new Set(items.map((i) => i.id));
  const attempts = args.attempts.filter((a) => ids.has(a.itemId));

  // The completing attempt (a first log, not a review) says where an item was finished
  const finishedVia = new Map<string, { source: "PLAN" | "STUDY"; doneOn: ISODate }>();
  for (const a of attempts) if (!a.reviewId) finishedVia.set(a.itemId, { source: a.source, doneOn: a.doneOn });
  const studyAttempts = attempts.filter((a) => a.source === "STUDY");
  const latestStudy = new Map<string, StudyAttemptInput>();
  for (const a of studyAttempts) latestStudy.set(a.itemId, a);

  const rowOf = (i: StudyItemInput): StudyRow => {
    const via = finishedVia.get(i.id);
    const done = i.status === "DONE";
    return {
      ...i,
      done,
      doneVia: done ? (via?.source ?? "PLAN") : null,
      undoable: done && via?.source === "STUDY" && i.completedOn === date,
      follows: i.afterId ? (titleOf.get(i.afterId) ?? null) : null,
      lastNote: latestStudy.get(i.id)?.note ?? null,
      lastResult: latestStudy.get(i.id)?.result ?? null,
    };
  };

  const sorted = [...items].sort((a, b) =>
    track === "DSA" && groupName(a) === groupName(b)
      ? (DSA_KIND_RANK[a.kind] ?? 2) - (DSA_KIND_RANK[b.kind] ?? 2) || a.order - b.order
      : a.order - b.order
  );
  // Groups in the order their first item appears in the syllabus
  const groups = new Map<string, StudyRow[]>();
  for (const i of [...items].sort((a, b) => a.order - b.order)) if (!groups.has(groupName(i))) groups.set(groupName(i), []);
  for (const i of sorted) groups.get(groupName(i))!.push(rowOf(i));
  const groupList = [...groups].map(([name, rows]) => ({ name, rows, done: rows.filter((r) => r.done).length }));

  const flat = groupList.flatMap((g) => g.rows);
  const open = flat.filter((r) => !r.done);
  const next = open.find((r) => r.priority === "CORE") ?? open[0] ?? null;

  const rowById = new Map(flat.map((r) => [r.id, r]));
  const due = args.reviews.filter((r) => r.source === "STUDY" && r.status === "PENDING" && r.dueOn <= date && ids.has(r.itemId));

  return {
    track,
    groups: groupList,
    continueId: next?.id ?? null,
    done: flat.filter((r) => r.done).length,
    total: flat.length,
    minutes: studyAttempts.reduce((n, a) => n + a.minutes, 0),
    minutesToday: studyAttempts.filter((a) => a.doneOn === date).reduce((n, a) => n + a.minutes, 0),
    doneToday: studyAttempts.filter((a) => !a.reviewId && a.doneOn === date).length,
    cardsDue: due.filter((r) => r.mode === "COMMUTE").length,
    rematches: due
      .filter((r) => r.mode === "DESK")
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
      .map((r) => ({ reviewId: r.id, item: rowById.get(r.itemId)!, step: r.step, total: r.total, estMinutes: r.estMinutes })),
  };
}

/** Per-track counts for the track tabs. */
export function studyTabs(items: Pick<StudyItemInput, "track" | "status">[], tracks: Track[]) {
  return tracks.map((track) => {
    const own = items.filter((i) => i.track === track);
    return { track, done: own.filter((i) => i.status === "DONE").length, total: own.length };
  });
}
