import { fromDbDate, type ISODate } from "./dates";
import { briefWarning, hourIST } from "./heartbeat";
import { prisma } from "./prisma";
import { PROGRAM_START } from "./program";
import { buildToday, type Entry, type Section, type Today } from "./queue";
import type { Mode, Track } from "./types";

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
  /** Set when this morning's brief should have gone out and didn't (roadmap-v1 §0.6) */
  briefWarning: string | null;
}

export interface ViewSection extends Omit<Section, "entries"> {
  cards: Card[];
}

export async function getTodayView(date: ISODate): Promise<TodayView> {
  const [items, reviews, setting] = await Promise.all([
    prisma.item.findMany({
      include: { attempts: { orderBy: { createdAt: "desc" }, take: 1, select: { note: true } } },
    }),
    prisma.review.findMany({
      where: { OR: [{ status: "PENDING", dueOn: { lte: new Date(`${date}T00:00:00Z`) } }, { completedOn: new Date(`${date}T00:00:00Z`) }] },
      include: { item: { select: { track: true } } },
    }),
    prisma.setting.findUnique({ where: { id: 1 } }),
  ]);

  const today = buildToday({
    date,
    startDate: setting ? fromDbDate(setting.startDate) : PROGRAM_START,
    lowEnergy: setting?.lowEnergyDates.includes(date) ?? false,
    items: items.map((i) => ({
      id: i.id,
      track: i.track,
      kind: i.kind,
      mode: i.mode,
      estMinutes: i.estMinutes,
      order: i.order,
      status: i.status,
      completedOn: fromDbDate(i.completedOn),
      availableOn: fromDbDate(i.availableOn),
      afterId: i.afterId,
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
    })),
  });

  const itemById = new Map(items.map((i) => [i.id, i]));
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
        lastNote: i.attempts[0]?.note ?? null,
      },
      review: review ? { id: review.id, mode: review.mode, step: review.step, total: review.gaps.length } : null,
    };
  };

  const view = (sections: Section[]): ViewSection[] =>
    sections.map(({ entries, ...rest }) => ({ ...rest, cards: entries.map(toCard) }));

  const warning = briefWarning({
    lastBriefOn: setting ? fromDbDate(setting.lastBriefOn) : null,
    lastBriefError: setting?.lastBriefError ?? null,
    today: date,
    hour: hourIST(new Date()),
    cronConfigured: !!process.env.CRON_SECRET,
  });

  return { ...today, commute: view(today.commute), desk: view(today.desk), briefWarning: warning };
}
