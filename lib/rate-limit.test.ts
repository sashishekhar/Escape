import { describe, expect, it } from "vitest";
import { LIMITS, authSecret, bucketFor, windowStart } from "./rate-limit";

describe("rate-limit buckets", () => {
  it("hash the value with the secret, per limit", () => {
    const a = bucketFor("loginIp", "203.0.113.7", "s1");
    expect(a.startsWith("loginIp:")).toBe(true);
    expect(a).not.toContain("203.0.113.7");
    expect(a).toBe(bucketFor("loginIp", "203.0.113.7", "s1"));
    expect(a).not.toBe(bucketFor("loginIp", "203.0.113.7", "s2"));
    expect(a.split(":")[1]).not.toBe(bucketFor("signupIp", "203.0.113.7", "s1").split(":")[1]);
  });

  it("count events inside the window only", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    expect(now.getTime() - windowStart("loginEmail", now).getTime()).toBe(LIMITS.loginEmail.windowMs);
  });

  it("need a secret in production", () => {
    expect(authSecret({ AUTH_SECRET: "a" })).toBe("a");
    expect(authSecret({ CRON_SECRET: "c" })).toBe("c");
    expect(authSecret({ NODE_ENV: "development" })).toBeTruthy();
    expect(() => authSecret({ NODE_ENV: "production" })).toThrow(/AUTH_SECRET/);
  });
});
