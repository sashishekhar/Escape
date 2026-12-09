import { describe, expect, it } from "vitest";
import type { TrackProgress } from "./data";
import { renderMorningEmail } from "./email";
import type { Card, TodayView } from "./today";

const card = (title: string, est: number, over: Partial<Card> = {}): Card => ({
  entry: { type: "item", id: title, estMinutes: est, done: false },
  item: {
    id: title, track: "DSA", kind: "PROBLEM", title, url: `https://leetcode.com/problems/${title}/`, pattern: null,
    difficulty: null, mode: "DESK", estMinutes: est, hint: null, diagnostic: false, lastNote: null,
  },
  review: null,
  ...over,
});

const view: TodayView = {
  date: "2026-10-19",
  day: 5,
  days: 111,
  week: 1,
  phase: "REACTIVATE",
  dayType: "WEEKDAY",
  dayMode: "NORMAL",
  lowEnergy: false,
  pipeline: [],
  warmup: [],
  sections: [
    {
      key: "dsa",
      title: "DSA",
      budget: 180,
      cards: [card("3sum", 35), card("lru<cache>", 35, { review: { id: "r", mode: "DESK", step: 0, total: 3 } })],
    },
    { key: "hld", title: "HLD", budget: 60, cards: [card("consistent-hashing", 45)] },
  ],
};

const tracks = [
  { track: "DSA", coreTotal: 87, coreDone: 12, stretchOpen: 21, skipped: 0, projection: { status: "BEHIND", pace: 80, finishOn: "2026-12-13", daysLate: 6, suggestedCut: 3 } },
  { track: "HLD", coreTotal: 44, coreDone: 2, stretchOpen: 0, skipped: 0, projection: { status: "NOT_ENOUGH_DATA", pace: 0, finishOn: null, daysLate: 0, suggestedCut: 0 } },
] as TrackProgress[];

describe("renderMorningEmail", () => {
  const email = renderMorningEmail({ view, yesterday: { items: 3, reviews: 1, minutes: 125 }, tracks, appUrl: "https://escape.example" });

  it("summarises the day in the subject", () => {
    expect(email.subject).toBe("Mon, 19 Oct: 1h 55m planned");
  });

  it("lists the day as one list with links, labelling reviews", () => {
    expect(email.html).toContain("Today · 1h 55m");
    expect(email.html).not.toContain("Commute");
    expect(email.text.indexOf("3sum")).toBeLessThan(email.text.indexOf("consistent-hashing"));
    expect(email.html).toContain('href="https://leetcode.com/problems/3sum/"');
    expect(email.text).toContain("Re-solve: lru<cache>");
  });

  it("escapes HTML in titles", () => {
    expect(email.html).toContain("Re-solve: lru&lt;cache&gt;");
    expect(email.html).not.toContain("lru<cache>");
  });

  it("includes yesterday and only meaningful projections", () => {
    expect(email.text).toContain("Yesterday: 3 items, 1 review, 2h 5m.");
    expect(email.text).toContain("DSA: ~6 days past 7 Dec (12/87)");
    expect(email.text).not.toContain("HLD:");
  });

  it("leads with interview steps when any are due", () => {
    const due = {
      application: { id: "a", title: "Razorpay · SDE <2>", url: "https://jobs.example/1", stage: "OA" as const, nextStepOn: "2026-10-19", notes: null, appliedOn: "2026-10-10" },
      label: "OA due today",
      past: false,
    };
    const e = renderMorningEmail({ view: { ...view, pipeline: [due] }, yesterday: { items: 0, reviews: 0, minutes: 0 }, tracks: [], appUrl: "x" });
    expect(e.text).toContain("INTERVIEW PIPELINE\n  - Razorpay · SDE <2>: OA due today");
    expect(e.text.indexOf("INTERVIEW PIPELINE")).toBeLessThan(e.text.indexOf("TODAY ("));
    expect(e.html).toContain("Razorpay · SDE &lt;2&gt;");
    expect(email.text).not.toContain("INTERVIEW PIPELINE");
  });

  it("names off and interview days in the subject", () => {
    const off = renderMorningEmail({ view: { ...view, dayMode: "OFF" }, yesterday: { items: 0, reviews: 0, minutes: 0 }, tracks: [], appUrl: "x" });
    expect(off.subject).toBe("Mon, 19 Oct: day off");
    expect(off.text).toContain("Off day");
    const interview = renderMorningEmail({ view: { ...view, dayMode: "INTERVIEW" }, yesterday: { items: 0, reviews: 0, minutes: 0 }, tracks: [], appUrl: "x" });
    expect(interview.subject).toBe("Mon, 19 Oct: interview day, warm-up only");
  });

  it("encourages instead of scolding after a missed day", () => {
    const e = renderMorningEmail({ view, yesterday: { items: 0, reviews: 0, minutes: 0 }, tracks: [], appUrl: "x" });
    expect(e.text).toContain("Yesterday: nothing logged. Today's list picks up where you left off.");
  });
});

describe("renderMorningEmail: in-app links", () => {
  it("links in-app pages with the full address, so they open from a mail client", () => {
    const study = card("Study: Decode Ways", 10, { item: { ...card("x", 10).item, title: "Study: Decode Ways", url: "/problems/decode-ways" } });
    const e = renderMorningEmail({
      view: { ...view, sections: [...view.sections, { key: "ai", title: "AI engineering", budget: 60, cards: [study] }] },
      yesterday: { items: 0, reviews: 0, minutes: 0 },
      tracks: [],
      appUrl: "https://escape.example/",
    });
    expect(e.html).toContain('href="https://escape.example/problems/decode-ways"');
    expect(e.html).toContain('href="https://leetcode.com/problems/3sum/"');
  });
});
