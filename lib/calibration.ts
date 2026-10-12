import { addDays, type ISODate } from "./dates";

/**
 * Estimate recalibration (roadmap-v1 §1.3): seed estimates are guesses, so once real solve times
 * exist, unstarted items are scaled by how long that track + kind actually takes you. Applied in
 * memory (Today's fill and the projections), never written back, so a re-seed or a bad week can't
 * corrupt the backlog.
 */

export const CALIBRATION_DAYS = 14;
/** Fewer samples than this and the seed estimate stands */
export const MIN_SAMPLES = 3;
export const MIN_FACTOR = 0.6;
export const MAX_FACTOR = 1.6;

export interface TimeSample {
  track: string;
  kind: string;
  estMinutes: number;
  minutes: number;
  doneOn: ISODate;
}

export const calibrationKey = (track: string, kind: string) => `${track}:${kind}`;

/** Actual ÷ estimated minutes per track + kind over the last two weeks, clamped and rounded to 0.05. */
export function calibrationFactors(samples: TimeSample[], today: ISODate): Map<string, number> {
  const from = addDays(today, -CALIBRATION_DAYS);
  const sums = new Map<string, { est: number; actual: number; n: number }>();
  for (const s of samples) {
    if (s.doneOn < from || s.doneOn >= today || s.estMinutes <= 0) continue;
    const key = calibrationKey(s.track, s.kind);
    const t = sums.get(key) ?? { est: 0, actual: 0, n: 0 };
    t.est += s.estMinutes;
    t.actual += s.minutes;
    t.n++;
    sums.set(key, t);
  }
  const factors = new Map<string, number>();
  for (const [key, t] of sums) {
    if (t.n < MIN_SAMPLES) continue;
    const f = Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, t.actual / t.est));
    factors.set(key, Math.round(f * 20) / 20);
  }
  return factors;
}

export function calibrated(estMinutes: number, track: string, kind: string, factors: Map<string, number>): number {
  const f = factors.get(calibrationKey(track, kind));
  return f === undefined ? estMinutes : Math.max(3, Math.round(estMinutes * f));
}
