import { describe, expect, it } from "vitest";
import { SESSION_DAYS, checkBearer, checkPassword, createSession, safeNextPath, verifySession } from "./auth";

const PW = "correct horse";
const NOW = Date.parse("2026-10-14T10:00:00Z");

describe("sessions", () => {
  it("accepts a fresh session signed with the current password", () => {
    expect(verifySession(createSession(PW, NOW), PW, NOW + 1000)).toBe(true);
  });

  it("rejects sessions after the password changes", () => {
    expect(verifySession(createSession(PW, NOW), "new password", NOW)).toBe(false);
  });

  it("expires after SESSION_DAYS", () => {
    const token = createSession(PW, NOW);
    expect(verifySession(token, PW, NOW + SESSION_DAYS * 86_400_000 - 1)).toBe(true);
    expect(verifySession(token, PW, NOW + SESSION_DAYS * 86_400_000 + 1)).toBe(false);
  });

  it("rejects tampered, malformed and missing tokens", () => {
    const [ts, sig] = createSession(PW, NOW).split(".");
    expect(verifySession(`${Number(ts) + 1}.${sig}`, PW, NOW)).toBe(false);
    expect(verifySession("garbage", PW, NOW)).toBe(false);
    expect(verifySession(undefined, PW, NOW)).toBe(false);
  });

  it("fails closed when no password is configured", () => {
    expect(verifySession(createSession(PW, NOW), undefined, NOW)).toBe(false);
    expect(checkPassword("", undefined)).toBe(false);
  });
});

describe("credential checks", () => {
  it("compares the password exactly", () => {
    expect(checkPassword(PW, PW)).toBe(true);
    expect(checkPassword(`${PW} `, PW)).toBe(false);
  });

  it("checks the cron bearer header", () => {
    expect(checkBearer("Bearer s3cret", "s3cret")).toBe(true);
    expect(checkBearer("Bearer wrong", "s3cret")).toBe(false);
    expect(checkBearer(null, "s3cret")).toBe(false);
    expect(checkBearer("Bearer ", "")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNextPath("/tracks/DSA?x=1")).toBe("/tracks/DSA?x=1");
    expect(safeNextPath("/")).toBe("/");
  });

  it("refuses anything a browser would send off-site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\\/evil.com", "https://evil.com", "evil.com", "", null, undefined]) {
      expect(safeNextPath(bad), String(bad)).toBe("/");
    }
  });
});
