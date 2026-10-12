import { fromDbDate, type ISODate } from "./dates";
import { calibrated } from "./calibration";
import { getCalibration, getDsaStrength, toApplication } from "./data";
import { pickWarmup, resolveDayMode, type WarmupCandidate } from "./day-mode";
import { dueSteps, hasInterviewOn, isApplication, type DueStep } from "./pipeline";
import { prisma } from "./prisma";
import { PROGRAM_START } from "./program";
import { isMockNote, isRealNote } from "./mock";
import { weakBefore } from "./review";
import { buildToday, type Entry, type Section, type Today } from "./queue";
import { PROBLEM_KIND, type Mode, type Track } from "./types";

export interface CardItem {
  id: string;
  track: Track;
  kind: string;
  title: string;
  url: string | null;
  pattern: string | null;
  difficulty: string | null;
  mode: Mode;
  estMinutes: number;
  hint: string | null;
  diagnostic: boolean;
  lastNote: string | null;
}

export interface Card {
  entry: Entry;
  item: CardItem;
  /** Set when this card is a spaced review of `item` */
  review: { id: string; mode: Mode; step: number; total: number } | null;
}

export interface TodayView extends Omit<Today, "commute" | "desk"> {
  commute: ViewSection[];
  desk: ViewSection[];
  /** Interview steps due today/tomorrow (or missed): shown above everything else */
  pipeline: DueStep[];
  /** Interview day only: solved-clean problems for the warm-up section */
  warmup: WarmupCandidate[];
}

export interface ViewSection extends Omit<Section, "entries"> {
  cards: Card[];
}

export async function getTodayView(date: ISODate): Promise<TodayView> {
  const [allItems, reviews, setting, dsaStrength, calibration] = await Promise.all([
    prisma.item.findMany({
      // Latest few: [0] gives the latest result; the note is the latest real one (a bare [Mock] tag isn't)
      include: { attempts: { orderBy: { createdAt: "desc" }, take: 5, select: { note: true, result: true, doneOn: true, reviewId: true } } },
    }),
    prisma.review.findMany({
      // All pending reviews: buildToday decides what's due (the week-8 sweep pulls weak ones forward)
      where: { OR: [{ status: "PENDING" }, { completedOn: new Date(`${date}T00:00:00Z`) }] },
      include: { item: { select: { track: true } } },
    }),
    prisma.setting.findUnique({ where: { id: 1 } }),
    // Solves before today only, so the list doesn't reshuffle while you work through it
    getDsaStrength(date),
    getCalibration(date),
  ]);
  // Applications live in the Item table but are never study quests
  const items = allItems.filter((i) => !isApplication(i));
  const applications = allItems.filter(isApplication).map(toApplication);
  const pipeline = dueSteps(applications, date);
  const dayMode = resolveDayMode(setting?.lowEnergyDates ?? [], date, hasInterviewOn(applications, date));
  const warmup =
    dayMode === "INTERVIEW"
      ? pickWarmup(
          items
            .filter((i) => i.track === "DSA" && i.kind === PROBLEM_KIND && i.status === "DONE")
            .map((i) => ({
              id: i.id,
              title: i.title,
              url: i.url,
              pattern: i.pattern,
              difficulty: i.difficulty,
              // The latest first solve: a "Shaky" flashcard or a missed mock shouldn't hide a clean solve
              lastResult: i.attempts.find((a) => !a.reviewId && !isMockNote(a.note))?.result ?? null,
            })),
          dsaStrength
        )
      : [];

  const itemById = new Map(items.map((i) => [i.id, i]));
  const isWeak = (itemId: string) =>
    weakBefore((itemById.get(itemId)?.attempts ?? []).map((a) => ({ result: a.result, doneOn: fromDbDate(a.doneOn) })), date);

  const today = buildToday({
    date,
    startDate: setting ? fromDbDate(setting.startDate) : PROGRAM_START,
    dayMode,
    dsaStrength,
    items: items.map((i) => ({
      id: i.id,
      track: i.track,
      kind: i.kind,
      mode: i.mode,
      // As long as that kind of work really takes you (lib/calibration.ts). Done cards too, so clearing
      // one doesn't shrink it back to the seed estimate and pull another item into today's list.
      estMinutes: calibrated(i.estMinutes, i.track, i.kind, calibration),
      order: i.order,
      status: i.status,
      completedOn: fromDbDate(i.completedOn),
      availableOn: fromDbDate(i.availableOn),
      afterId: i.afterId,
      pattern: i.pattern,
      diagnostic: i.diagnostic,
      priority: i.priority,
    })),
    reviews: reviews.map((r) => ({
      id: r.id,
      itemId: r.itemId,
      track: r.item.track,
      mode: r.mode,
      estMinutes: r.estMinutes,
      dueOn: fromDbDate(r.dueOn),
      status: r.status,
      completedOn: fromDbDate(r.completedOn),
      weak: r.item.track === "DSA" && isWeak(r.itemId),
    })),
  });

  const reviewById = new Map(reviews.map((r) => [r.id, r]));

  const toCard = (entry: Entry): Card => {
    const review = entry.type === "review" ? reviewById.get(entry.id)! : null;
    const i = itemById.get(review ? review.itemId : entry.id)!;
    return {
      entry,
      item: {
        id: i.id,
        track: i.track,
        kind: i.kind,
        title: i.title,
        url: i.url,
        pattern: i.pattern,
        difficulty: i.difficulty,
        mode: i.mode,
        estMinutes: i.estMinutes,
        hint: i.hint,
        diagnostic: i.diagnostic,
        lastNote: i.attempts.find((a) => isRealNote(a.note))?.note ?? null,
      },
      review: review ? { id: review.id, mode: review.mode, step: review.step, total: review.gaps.length } : null,
    };
  };

  const view = (sections: Section[]): ViewSection[] =>
    sections.map(({ entries, ...rest }) => ({ ...rest, cards: entries.map(toCard) }));

  return { ...today, commute: view(today.commute), desk: view(today.desk), pipeline, warmup };
}
