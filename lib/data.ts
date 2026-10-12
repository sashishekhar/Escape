import { addDays, fromDbDate, toDbDate, todayIST, type ISODate } from "./dates";
import { APPLICATION_KIND, applicationCounts, sortApplications, toStage, type Application } from "./pipeline";
import { prisma } from "./prisma";
import { CALIBRATION_DAYS, calibrated, calibrationFactors } from "./calibration";
import { restDays } from "./day-mode";
import { buildRevisionSheet } from "./revision";
import { REAL_NOTE, isMockNote, isRealNote, mockStats, type MockCandidate } from "./mock";
import { PROGRAM_START, PROGRAM_WEEKS } from "./program";
import { projectTrack, type Projection } from "./projection";
import { patternKey, patternStrength } from "./strength";
import { PROBLEM_KIND, type Result, type Track } from "./types";

export const TRACKS: Track[] = ["DSA", "HLD", "LLD", "WEBDEV", "CAREER"];

// ---------- Pipeline ----------

type ApplicationRow = { id: string; title: string; url: string | null; pattern: string | null; availableOn: Date | null; hint: string | null; createdAt: Date };

export function toApplication(i: ApplicationRow): Application {
  return {
    id: i.id,
    title: i.title,
    url: i.url,
    stage: toStage(i.pattern),
    nextStepOn: fromDbDate(i.availableOn),
    notes: i.hint,
    appliedOn: todayIST(i.createdAt),
  };
}

export async function getApplications(): Promise<Application[]> {
  const rows = await prisma.item.findMany({ where: { kind: APPLICATION_KIND } });
  return rows.map(toApplication);
}

export async function getPipeline(today: ISODate) {
  const [applications, setting] = await Promise.all([getApplications(), prisma.setting.findUnique({ where: { id: 1 } })]);
  const startDate = setting ? fromDbDate(setting.startDate) : PROGRAM_START;
  return { applications: sortApplications(applications), counts: applicationCounts(applications, today, startDate) };
}

// ---------- Estimate calibration ----------

/** Actual vs estimated time per track + kind over the last two weeks (lib/calibration.ts). Mocks don't count. */
export async function getCalibration(today: ISODate): Promise<Map<string, number>> {
  const attempts = await prisma.attempt.findMany({
    where: {
      reviewId: null,
      doneOn: { gte: toDbDate(addDays(today, -CALIBRATION_DAYS)), lt: toDbDate(today) },
      item: { kind: { not: APPLICATION_KIND } },
    },
    select: { minutes: true, doneOn: true, note: true, item: { select: { track: true, kind: true, estMinutes: true } } },
  });
  return calibrationFactors(
    attempts
      .filter((a) => !isMockNote(a.note))
      .map((a) => ({ track: a.item.track, kind: a.item.kind, estMinutes: a.item.estMinutes, minutes: a.minutes, doneOn: fromDbDate(a.doneOn) })),
    today
  );
}

// ---------- Mock interviews ----------

/** Solved DSA problems with the last day you touched them, for lib/mock.ts pickMock. */
export async function getMockPool(): Promise<MockCandidate[]> {
  const items = await prisma.item.findMany({
    // Problems you solved, not worked solutions you read, revision blocks or videos
    where: { track: "DSA", kind: PROBLEM_KIND, status: "DONE" },
    include: { attempts: { orderBy: { doneOn: "desc" }, take: 1, select: { doneOn: true } } },
  });
  return items.map((i) => ({
    id: i.id,
    title: i.title,
    url: i.url,
    pattern: i.pattern,
    difficulty: i.difficulty,
    lastAttemptOn: i.attempts[0] ? fromDbDate(i.attempts[0].doneOn) : null,
  }));
}

// ---------- DSA strength ----------

/**
 * Pattern strength from DSA solves logged before `before` (lib/strength.ts). Counts first solves
 * and timed rematches; phone flashcards are recall checks, not solves, so they're left out.
 */
export async function getDsaStrength(before: ISODate): Promise<Map<string, number>> {
  const attempts = await prisma.attempt.findMany({
    where: {
      doneOn: { lt: toDbDate(before) },
      item: { track: "DSA", kind: PROBLEM_KIND },
      OR: [{ reviewId: null }, { review: { is: { mode: "DESK" } } }],
    },
    select: { result: true, minutes: true, confidence: true, doneOn: true, item: { select: { pattern: true, difficulty: true } } },
  });
  return patternStrength(
    attempts.map((a) => ({
      pattern: a.item.pattern,
      difficulty: a.item.difficulty,
      result: a.result,
      minutes: a.minutes,
      confidence: a.confidence,
      doneOn: fromDbDate(a.doneOn),
    }))
  );
}

// ---------- Review ----------

export interface Flashcard {
  reviewId: string;
  title: string;
  track: Track;
  pattern: string | null;
  url: string | null;
  note: string | null;
  step: number;
  total: number;
}

export async function getReviewDeck(today: ISODate) {
  const [due, upcoming] = await Promise.all([
    prisma.review.findMany({
      where: { status: "PENDING", dueOn: { lte: toDbDate(today) } },
      orderBy: { dueOn: "asc" },
      include: {
        item: {
          select: {
            title: true,
            track: true,
            pattern: true,
            url: true,
            attempts: { where: REAL_NOTE, orderBy: { createdAt: "desc" }, take: 1, select: { note: true } },
          },
        },
      },
    }),
    prisma.review.groupBy({
      by: ["dueOn"],
      where: { status: "PENDING", dueOn: { gt: toDbDate(today), lte: toDbDate(addDays(today, 7)) } },
      _count: true,
      orderBy: { dueOn: "asc" },
    }),
  ]);

  const flashcards: Flashcard[] = due
    .filter((r) => r.mode === "COMMUTE")
    .map((r) => ({
      reviewId: r.id,
      title: r.item.title,
      track: r.item.track,
      pattern: r.item.pattern,
      url: r.item.url,
      note: r.item.attempts[0]?.note ?? null,
      step: r.step,
      total: r.gaps.length,
    }));

  return {
    flashcards,
    deskDue: due.filter((r) => r.mode === "DESK").length,
    upcoming: upcoming.map((u) => ({ date: fromDbDate(u.dueOn), count: u._count })),
  };
}

// ---------- Notes ----------

export interface NoteEntry {
  attemptId: string;
  itemId: string;
  title: string;
  track: Track;
  pattern: string | null;
  url: string | null;
  note: string;
  result: Result;
  doneOn: ISODate;
  isReview: boolean;
}

export async function getNotes(): Promise<NoteEntry[]> {
  const attempts = await prisma.attempt.findMany({
    where: REAL_NOTE,
    orderBy: { createdAt: "desc" },
    include: { item: { select: { title: true, track: true, pattern: true, url: true } } },
  });
  return attempts.map((a) => ({
    attemptId: a.id,
    itemId: a.itemId,
    title: a.item.title,
    track: a.item.track,
    pattern: a.item.pattern,
    url: a.item.url,
    note: a.note!,
    result: a.result,
    doneOn: fromDbDate(a.doneOn),
    isReview: a.reviewId !== null,
  }));
}

export async function getRevisionSheet() {
  const items = await prisma.item.findMany({
    where: { kind: { not: APPLICATION_KIND }, attempts: { some: {} } },
    include: { attempts: { orderBy: { createdAt: "desc" }, select: { note: true, result: true } } },
  });
  return buildRevisionSheet(
    items.map((i) => ({
      id: i.id,
      title: i.title,
      track: i.track,
      pattern: i.pattern,
      url: i.url,
      result: i.attempts[0].result,
      note: i.attempts.find((a) => isRealNote(a.note))?.note ?? null,
    }))
  );
}

// ---------- Backlog ----------

export interface BacklogItem {
  id: string;
  title: string;
  url: string | null;
  kind: string;
  pattern: string | null;
  difficulty: string | null;
  mode: "COMMUTE" | "DESK";
  estMinutes: number;
  priority: "CORE" | "STRETCH";
  status: "TODO" | "DONE" | "SKIPPED";
  diagnostic: boolean;
  completedOn: ISODate | null;
  lastResult: Result | null;
  waitingFor: string | null;
  /** Moved to top / added as next (negative order): served before the automatic DSA order */
  pinned: boolean;
}

export async function getBacklog(track: Track): Promise<BacklogItem[]> {
  const items = await prisma.item.findMany({
    where: { track, kind: { not: APPLICATION_KIND } },
    orderBy: { order: "asc" },
    include: {
      attempts: { orderBy: { createdAt: "desc" }, take: 1, select: { result: true } },
      after: { select: { title: true, status: true } },
    },
  });
  return items.map((i) => ({
    id: i.id,
    title: i.title,
    url: i.url,
    kind: i.kind,
    pattern: i.pattern,
    difficulty: i.difficulty,
    mode: i.mode,
    estMinutes: i.estMinutes,
    priority: i.priority,
    status: i.status,
    diagnostic: i.diagnostic,
    completedOn: fromDbDate(i.completedOn),
    lastResult: i.attempts[0]?.result ?? null,
    waitingFor: i.after && i.after.status !== "DONE" ? i.after.title : null,
    pinned: i.order < 0,
  }));
}

// ---------- Progress ----------

export interface TrackProgress {
  track: Track;
  coreTotal: number;
  coreDone: number;
  stretchOpen: number;
  skipped: number;
  projection: Projection;
}

export interface PatternStat {
  pattern: string;
  total: number;
  done: number;
  /** 0–1 from recent solves (lib/strength.ts), the same number Today ranks by; null until solved */
  strength: number | null;
  avgMinutes: number | null;
}

export async function getProgress(today: ISODate) {
  // Includes today's solves; Today's list picks them up from tomorrow
  const [items, attempts, reviewsDone, strength, setting, calibration] = await Promise.all([
    prisma.item.findMany({
      where: { kind: { not: APPLICATION_KIND } },
      select: { id: true, track: true, kind: true, pattern: true, priority: true, status: true, estMinutes: true, order: true, afterId: true },
      orderBy: { order: "desc" },
    }),
    prisma.attempt.findMany({ select: { itemId: true, reviewId: true, result: true, minutes: true, doneOn: true, createdAt: true, note: true } }),
    prisma.review.count({ where: { status: "DONE" } }),
    getDsaStrength(addDays(today, 1)),
    prisma.setting.findUnique({ where: { id: 1 } }),
    getCalibration(today),
  ]);
  const est = (i: { track: string; kind: string; estMinutes: number }) => calibrated(i.estMinutes, i.track, i.kind, calibration);
  const endDate = addDays(setting ? fromDbDate(setting.startDate) : PROGRAM_START, PROGRAM_WEEKS * 7 - 1);
  const rest = restDays(setting?.lowEnergyDates ?? []);
  const trackOf = new Map(items.map((i) => [i.id, i.track]));
  // Follow-ups of a skipped parent can never unlock (skips made before skipping cascaded): not remaining work
  const statusOf = new Map(items.map((i) => [i.id, i.status]));
  const afterOf = new Map(items.map((i) => [i.id, i.afterId]));
  const orphaned = (i: { afterId: string | null; status: string }) => {
    if (i.status !== "TODO") return false;
    // Any skipped ancestor blocks it: chains like walkthrough part 1 → 2 → 3 → rehearsal
    for (let p = i.afterId, hops = 0; p && hops < 50; p = afterOf.get(p) ?? null, hops++) {
      if (statusOf.get(p) === "SKIPPED") return true;
    }
    return false;
  };

  const tracks: TrackProgress[] = TRACKS.map((track) => {
    const own = items.filter((i) => i.track === track);
    const core = own.filter((i) => i.priority === "CORE" && i.status !== "SKIPPED" && !orphaned(i));
    const minutesByDay: Record<ISODate, number> = {};
    for (const a of attempts) {
      // Only first solves count toward pace: rematches and mocks redo work that's already done
      if (a.reviewId || isMockNote(a.note) || trackOf.get(a.itemId) !== track) continue;
      const d = fromDbDate(a.doneOn);
      minutesByDay[d] = (minutesByDay[d] ?? 0) + a.minutes;
    }
    // `items` is ordered by order desc, so stretch items come out in cut order (end of backlog first)
    const stretch = own.filter((i) => i.priority === "STRETCH" && i.status === "TODO" && !orphaned(i));
    return {
      track,
      coreTotal: core.length,
      coreDone: core.filter((i) => i.status === "DONE").length,
      stretchOpen: stretch.length,
      skipped: own.filter((i) => i.status === "SKIPPED").length,
      projection: projectTrack({
        today,
        endDate,
        remainingMinutes: core.filter((i) => i.status === "TODO").reduce((n, i) => n + est(i), 0),
        minutesByDay,
        stretchMinutes: stretch.map(est),
        restDays: rest,
      }),
    };
  });

  // DSA patterns: avg time of first solves, strength from the same function Today ranks by
  const firstAttempt = new Map<string, (typeof attempts)[number]>();
  for (const a of [...attempts].sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime())) {
    if (!a.reviewId && !firstAttempt.has(a.itemId)) firstAttempt.set(a.itemId, a);
  }
  const byPattern = new Map<string, PatternStat & { minutes: number; attempted: number }>();
  for (const i of items.filter((x) => x.track === "DSA" && x.kind === PROBLEM_KIND && x.status !== "SKIPPED")) {
    const key = patternKey(i.pattern);
    const s = byPattern.get(key) ?? { pattern: key, total: 0, done: 0, strength: strength.get(key) ?? null, avgMinutes: null, minutes: 0, attempted: 0 };
    s.total++;
    if (i.status === "DONE") s.done++;
    const a = firstAttempt.get(i.id);
    if (a) {
      s.attempted++;
      s.minutes += a.minutes;
    }
    byPattern.set(key, s);
  }
  const patterns: PatternStat[] = [...byPattern.values()].map(({ minutes, attempted, ...s }) => ({
    ...s,
    avgMinutes: attempted ? Math.round(minutes / attempted) : null,
  }));

  return {
    endDate,
    calibration: [...calibration].map(([key, factor]) => ({ key, factor })),
    mocks: mockStats(attempts),
    tracks,
    patterns,
    totals: {
      minutes: attempts.reduce((n, a) => n + a.minutes, 0),
      attempts: attempts.length,
      reviewsDone,
      activeDays: new Set(attempts.map((a) => fromDbDate(a.doneOn))).size,
    },
  };
}
