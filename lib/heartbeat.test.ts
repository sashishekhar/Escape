import { describe, expect, it } from "vitest";
import { briefWarning, hourIST } from "./heartbeat";

const base = { lastBriefOn: "2026-10-15", lastBriefError: null, today: "2026-10-16", hour: 9, cronConfigured: true };

describe("briefWarning", () => {
  it("stays quiet when today's brief sent", () => {
    expect(briefWarning({ ...base, lastBriefOn: "2026-10-16" })).toBeNull();
  });

  it("waits until 08:00 IST, since Hobby crons can fire late in their hour", () => {
    expect(briefWarning({ ...base, hour: 7 })).toBeNull();
    expect(briefWarning({ ...base, hour: 8 })).toMatch(/didn't send/);
  });

  it("explains why when the send failed", () => {
    expect(briefWarning({ ...base, lastBriefError: "Resend 401: invalid key" })).toBe(
      "Morning brief didn't send today: Resend 401: invalid key"
    );
    expect(briefWarning(base)).toMatch(/cron didn't run/);
  });

  it("is off without a cron (local dev)", () => {
    expect(briefWarning({ ...base, cronConfigured: false })).toBeNull();
  });
});

describe("hourIST", () => {
  it("converts UTC to IST (+05:30)", () => {
    expect(hourIST(new Date("2026-10-16T01:30:00Z"))).toBe(7);
    expect(hourIST(new Date("2026-10-16T02:29:00Z"))).toBe(7);
    expect(hourIST(new Date("2026-10-16T02:30:00Z"))).toBe(8);
    expect(hourIST(new Date("2026-10-15T18:30:00Z"))).toBe(0);
  });
});
