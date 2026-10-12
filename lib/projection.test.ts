import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { projectTrack } from "./projection";

const TODAY = "2026-11-01";
const END = "2026-12-07";

/** `minutes` per day for each of the `days` days before today */
function history(days: number, minutes: number): Record<string, number> {
  return Object.fromEntries(Array.from({ length: days }, (_, i) => [addDays(TODAY, -1 - i), minutes]));
}

describe("projectTrack", () => {
  it("reports DONE when nothing is left", () => {
    expect(projectTrack({ today: TODAY, endDate: END, remainingMinutes: 0, minutesByDay: {}, stretchMinutes: [] }).status).toBe("DONE");
  });

  it("waits for a few days of logs before projecting", () => {
    const p = projectTrack({ today: TODAY, endDate: END, remainingMinutes: 600, minutesByDay: history(2, 100), stretchMinutes: [] });
    expect(p.status).toBe("NOT_ENOUGH_DATA");
    expect(p.finishOn).toBeNull();
  });

  it("ignores minutes logged today when computing pace", () => {
    const p = projectTrack({
      today: TODAY,
      endDate: END,
      remainingMinutes: 700,
      minutesByDay: { ...history(7, 100), [TODAY]: 500 },
      stretchMinutes: [],
    });
    expect(p.pace).toBe(100);
  });

  it("projects finish from the 7-day average pace", () => {
    // 100 min/day, 700 min left → 7 days including today
    const p = projectTrack({ today: TODAY, endDate: END, remainingMinutes: 700, minutesByDay: history(7, 100), stretchMinutes: [] });
    expect(p).toMatchObject({ status: "ON_TRACK", pace: 100, finishOn: "2026-11-07", daysLate: 0 });
  });

  it("counts missing days in the window as zero (pace drops after a break)", () => {
    const p = projectTrack({ today: TODAY, endDate: END, remainingMinutes: 700, minutesByDay: history(3, 140), stretchMinutes: [] });
    expect(p.pace).toBe(60);
  });

  it("flags BEHIND and suggests how many STRETCH items to cut", () => {
    // 60 min/day, 3000 min left → 50 days → 20 Dec, 13 days late → 780 min to save
    const p = projectTrack({
      today: TODAY,
      endDate: END,
      remainingMinutes: 3000,
      minutesByDay: history(7, 60),
      stretchMinutes: [50, 50, 200, 200, 200, 200],
    });
    expect(p.status).toBe("BEHIND");
    expect(p.finishOn).toBe("2026-12-20");
    expect(p.daysLate).toBe(13);
    expect(p.suggestedCut).toBe(6); // 50+50+200+200+200+200 = 900 ≥ 780
  });
});

describe("projectTrack: rest days", () => {
  it("leaves off and interview days out of the pace", () => {
    const today = "2026-11-10";
    const sickDay = addDays(today, -3);
    // 60 min on each of the last 7 days except a sick day
    const minutesByDay = Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => addDays(today, -1 - i)).map((d) => [d, d === sickDay ? 0 : 60])
    );
    const base = { today, endDate: "2026-12-07", remainingMinutes: 6000, minutesByDay, stretchMinutes: [] };
    const plain = projectTrack(base);
    const rested = projectTrack({ ...base, restDays: new Set([sickDay]) });
    expect(plain.pace).toBeCloseTo(360 / 7);
    expect(rested.pace).toBe(60);
    expect(rested.finishOn! < plain.finishOn!).toBe(true);
  });
});
