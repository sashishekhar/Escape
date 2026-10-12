import { describe, expect, it } from "vitest";
import { calibrated, calibrationFactors, type TimeSample } from "./calibration";

const today = "2026-11-10";
const s = (minutes: number, over: Partial<TimeSample> = {}): TimeSample => ({
  track: "DSA", kind: "PROBLEM", estMinutes: 35, minutes, doneOn: "2026-11-05", ...over,
});

describe("calibrationFactors", () => {
  it("scales by actual over estimated time once there are 3 samples", () => {
    expect(calibrationFactors([s(42), s(42)], today).size).toBe(0);
    expect(calibrationFactors([s(42), s(42), s(42)], today).get("DSA:PROBLEM")).toBe(1.2);
  });

  it("clamps to 0.6–1.6 so one bad week can't wreck the plan", () => {
    expect(calibrationFactors([s(200), s(200), s(200)], today).get("DSA:PROBLEM")).toBe(1.6);
    expect(calibrationFactors([s(5), s(5), s(5)], today).get("DSA:PROBLEM")).toBe(0.6);
  });

  it("only looks at the last 14 days before today, per track and kind", () => {
    const old = [s(70, { doneOn: "2026-10-20" }), s(70, { doneOn: "2026-10-21" }), s(70, { doneOn: "2026-10-22" })];
    const todays = [s(70, { doneOn: today }), s(70, { doneOn: today }), s(70, { doneOn: today })];
    expect(calibrationFactors([...old, ...todays], today).size).toBe(0);
    const hld = [1, 2, 3].map(() => s(15, { track: "HLD", kind: "RECALL", estMinutes: 30 }));
    expect(calibrationFactors(hld, today).get("HLD:RECALL")).toBe(0.6);
  });
});

describe("calibrated", () => {
  it("applies the factor for that track + kind only", () => {
    const f = new Map([["DSA:PROBLEM", 1.2]]);
    expect(calibrated(35, "DSA", "PROBLEM", f)).toBe(42);
    expect(calibrated(45, "HLD", "WATCH", f)).toBe(45);
  });
});
