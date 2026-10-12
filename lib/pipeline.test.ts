import { describe, expect, it } from "vitest";
import {
  applicationCounts,
  applicationTitle,
  dueSteps,
  hasInterviewOn,
  isActive,
  nextStage,
  sortApplications,
  toStage,
  type Application,
} from "./pipeline";

const START = "2026-10-15"; // Thursday
let n = 0;
const app = (over: Partial<Application> = {}): Application => ({
  id: `a${++n}`,
  title: `Company ${n}`,
  url: null,
  stage: "APPLIED",
  nextStepOn: null,
  notes: null,
  appliedOn: "2026-11-02",
  ...over,
});

describe("stages", () => {
  it("climbs Applied → OA → rounds → Offer, one tap at a time", () => {
    expect(nextStage("APPLIED")).toBe("OA");
    expect(nextStage("OA")).toBe("ROUND_1");
    expect(nextStage("ROUND_4")).toBe("OFFER");
    expect(nextStage("OFFER")).toBeNull();
    expect(nextStage("REJECTED")).toBeNull();
  });

  it("treats rejected and no-reply as closed, an offer as still open", () => {
    expect(isActive("OFFER")).toBe(true);
    expect(isActive("REJECTED")).toBe(false);
    expect(isActive("GHOSTED")).toBe(false);
  });

  it("reads unknown stage text as Applied", () => {
    expect(toStage("ROUND_2")).toBe("ROUND_2");
    expect(toStage(null)).toBe("APPLIED");
    expect(toStage("whatever")).toBe("APPLIED");
  });
});

describe("dueSteps", () => {
  const today = "2026-11-05";

  it("shows steps due today, tomorrow or already past, soonest first", () => {
    const oa = app({ stage: "OA", nextStepOn: "2026-11-06" });
    const round = app({ stage: "ROUND_2", nextStepOn: today });
    const missed = app({ nextStepOn: "2026-11-03" });
    const later = app({ stage: "OA", nextStepOn: "2026-11-07" });
    const undated = app();
    const closed = app({ stage: "REJECTED", nextStepOn: today });
    const due = dueSteps([oa, round, missed, later, undated, closed], today);
    expect(due.map((d) => d.label)).toEqual(["Follow up was due 3 Nov: update it", "Round 2 today", "OA due tomorrow"]);
    expect(due.map((d) => d.past)).toEqual([true, false, false]);
  });
});

describe("hasInterviewOn", () => {
  it("is true for an interview round that day, not for an OA or another day", () => {
    expect(hasInterviewOn([app({ stage: "ROUND_1", nextStepOn: "2026-11-05" })], "2026-11-05")).toBe(true);
    expect(hasInterviewOn([app({ stage: "OA", nextStepOn: "2026-11-05" })], "2026-11-05")).toBe(false);
    expect(hasInterviewOn([app({ stage: "ROUND_2", nextStepOn: "2026-11-06" })], "2026-11-05")).toBe(false);
  });
});

describe("applicationCounts", () => {
  it("counts this program week (Thu–Wed) and the total", () => {
    const apps = [
      app({ appliedOn: "2026-10-28" }), // Wed, week 2
      app({ appliedOn: "2026-10-29" }), // Thu, week 3 starts
      app({ appliedOn: "2026-11-02" }),
    ];
    expect(applicationCounts(apps, "2026-11-02", START)).toMatchObject({ thisWeek: 2, total: 3, weeklyTarget: 5 });
  });
});

describe("applicationCounts after the program", () => {
  it("keeps counting calendar weeks after week 8 instead of piling everything into week 8", () => {
    const apps = ["2026-12-03", "2026-12-20", "2027-01-15"].map((d) => app({ appliedOn: d }));
    expect(applicationCounts(apps, "2027-01-15", START).thisWeek).toBe(1);
  });
});

describe("sortApplications", () => {
  it("puts active ones first by next step (undated last), then closed ones", () => {
    const soon = app({ nextStepOn: "2026-11-03" });
    const undated = app();
    const later = app({ nextStepOn: "2026-11-09" });
    const closed = app({ stage: "GHOSTED", nextStepOn: "2026-11-01" });
    expect(sortApplications([closed, undated, later, soon])).toEqual([soon, later, undated, closed]);
  });
});

it("joins company and role", () => {
  expect(applicationTitle(" Razorpay ", " SDE 2 ")).toBe("Razorpay · SDE 2");
  expect(applicationTitle("Zerodha", "")).toBe("Zerodha");
});
