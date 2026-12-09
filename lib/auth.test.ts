import { describe, expect, it } from "vitest";
import { SESSION_DAYS, checkBearer, hashSessionToken, isWellFormedSessionToken, newSessionToken, safeNextPath, sessionExpiry, shouldExtend } from "./auth";

const NOW = new Date("2026-12-09T10:00:00Z");

describe("session tokens", () => {
  it("are 256-bit random, well-formed, and never stored as themselves", () => {
    const a = newSessionToken();
    expect(isWellFormedSessionToken(a)).toBe(true);
    expect(a).not.toBe(newSessionToken());
    expect(hashSessionToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(a)).not.toContain(a);
    expect(hashSessionToken(a)).toBe(hashSessionToken(a));
  });

  it("rejects malformed tokens before touching the database", () => {
    for (const bad of [undefined, null, "", "short", "A".repeat(42), `${"A".repeat(42)}!`, "1700000000000.signature"]) {
      expect(isWellFormedSessionToken(bad), String(bad)).toBe(false);
    }
  });

  it("slides the expiry, writing at most once a day", () => {
    expect(sessionExpiry(NOW).getTime() - NOW.getTime()).toBe(SESSION_DAYS * 86_400_000);
    expect(shouldExtend(NOW, new Date(NOW.getTime() + 86_400_000 - 1))).toBe(false);
    expect(shouldExtend(NOW, new Date(NOW.getTime() + 86_400_000))).toBe(true);
  });
});

describe("cron bearer", () => {
  it("checks the header exactly and fails closed without a secret", () => {
    expect(checkBearer("Bearer s3cret", "s3cret")).toBe(true);
    expect(checkBearer("Bearer wrong", "s3cret")).toBe(false);
    expect(checkBearer(null, "s3cret")).toBe(false);
    expect(checkBearer("Bearer ", "")).toBe(false);
    expect(checkBearer("Bearer undefined", undefined)).toBe(false);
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
