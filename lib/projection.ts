import { addDays, diffDays, type ISODate } from "./dates";

/** Days of logs needed before a pace-based projection is shown. */
export const MIN_ACTIVE_DAYS = 3;
const PACE_WINDOW_DAYS = 7;

export type ProjectionStatus = "DONE" | "ON_TRACK" | "BEHIND" | "NOT_ENOUGH_DATA";

export interface Projection {
  status: ProjectionStatus;
  /** Average minutes per calendar day spent on new (non-review) items, last 7 days */
  pace: number;
  finishOn: ISODate | null;
  daysLate: number;
  /** STRETCH items to skip so the projection lands on the end date */
  suggestedCut: number;
}

/**
 * Projected finish for one track (Features §7): remaining CORE minutes ÷ recent pace.
 * `minutesByDay` maps IST dates to minutes logged on new items of this track.
 * `stretchMinutes` are the estimates of the track's open STRETCH items, in the order they'd be cut.
 */
export function projectTrack(args: {
  today: ISODate;
  endDate: ISODate;
  remainingMinutes: number;
  minutesByDay: Record<ISODate, number>;
  stretchMinutes: number[];
  /** Off and interview days: left out of the pace, so a sick day doesn't push the finish date back */
  restDays?: Set<ISODate>;
}): Projection {
  const { today, endDate, remainingMinutes, minutesByDay, stretchMinutes, restDays = new Set<ISODate>() } = args;
  const none = { pace: 0, finishOn: null, daysLate: 0, suggestedCut: 0 };
  if (remainingMinutes <= 0) return { status: "DONE", ...none };

  // Window ends yesterday: today is still in progress and would drag the pace down
  const window = Array.from({ length: PACE_WINDOW_DAYS }, (_, i) => addDays(today, -1 - i)).filter((d) => !restDays.has(d));
  const activeDays = Object.entries(minutesByDay).filter(([d, m]) => m > 0 && d < today).length;
  const total = window.reduce((n, d) => n + (minutesByDay[d] ?? 0), 0);
  const pace = window.length ? total / window.length : 0;
  if (activeDays < MIN_ACTIVE_DAYS || pace <= 0) return { status: "NOT_ENOUGH_DATA", ...none, pace };

  const finishOn = addDays(today, Math.ceil(remainingMinutes / pace) - 1);
  const daysLate = Math.max(0, diffDays(finishOn, endDate));
  if (daysLate === 0) return { status: "ON_TRACK", pace, finishOn, daysLate, suggestedCut: 0 };

  // Cut STRETCH items until the time saved covers the overrun
  let toSave = daysLate * pace;
  let suggestedCut = 0;
  for (const m of stretchMinutes) {
    if (toSave <= 0) break;
    toSave -= m;
    suggestedCut++;
  }
  return { status: "BEHIND", pace, finishOn, daysLate, suggestedCut };
}
