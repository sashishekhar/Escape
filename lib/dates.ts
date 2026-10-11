/** Calendar date in IST, formatted YYYY-MM-DD. All scheduling works on these strings. */
export type ISODate = string;

const IST = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayIST(now: Date = new Date()): ISODate {
  return IST.format(now);
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffDays(to: ISODate, from: ISODate): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
  );
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(date: ISODate): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Prisma `@db.Date` columns round-trip as UTC midnight. */
export function toDbDate(date: ISODate): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function fromDbDate(date: Date): ISODate;
export function fromDbDate(date: Date | null): ISODate | null;
export function fromDbDate(date: Date | null): ISODate | null {
  return date ? date.toISOString().slice(0, 10) : null;
}
