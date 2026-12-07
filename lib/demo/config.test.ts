import { describe, expect, it } from "vitest";
import { DEMO, demoState, effectiveExpiry, idleCutoff, sameDatabase, shouldTouch } from "./config";

const t0 = new Date("2026-12-07T10:00:00Z");
const at = (min: number) => new Date(t0.getTime() + min * 60_000);
const session = (o: Partial<{ status: "ACTIVE" | "EXPIRED" | "REVOKED"; expiresAt: Date; lastActiveAt: Date }> = {}) => ({
  status: "ACTIVE" as const,
  expiresAt: at(60),
  lastActiveAt: t0,
  ...o,
});

describe("demo policy", () => {
  it("defaults to the spec's values", () => {
    expect(DEMO.lifetimeMs).toBe(60 * 60_000);
    expect(DEMO.idleMs).toBe(20 * 60_000);
    expect(DEMO.createLimit).toBe(5);
    expect(DEMO.createWindowMs).toBe(15 * 60_000);
  });

  it("is live inside both limits", () => {
    expect(demoState(session(), at(1))).toEqual({ ok: true });
    expect(demoState(session({ lastActiveAt: at(30) }), at(45))).toEqual({ ok: true });
  });

  it("ends at the absolute expiry, however active", () => {
    expect(demoState(session({ lastActiveAt: at(59.9) }), at(60))).toEqual({ ok: false, reason: "expired" });
    expect(demoState(session({ lastActiveAt: at(59.9) }), at(61))).toEqual({ ok: false, reason: "expired" });
  });

  it("ends after the idle timeout", () => {
    expect(demoState(session(), at(19.9))).toEqual({ ok: true });
    expect(demoState(session(), at(20))).toEqual({ ok: false, reason: "idle" });
  });

  it("refuses revoked and expired sessions whatever their times say", () => {
    expect(demoState(session({ status: "REVOKED" }), at(1))).toEqual({ ok: false, reason: "revoked" });
    expect(demoState(session({ status: "EXPIRED" }), at(1))).toEqual({ ok: false, reason: "expired" });
  });

  it("activity never extends the absolute lifetime", () => {
    // Active right up to the end: effective expiry is still expiresAt
    expect(effectiveExpiry(session({ lastActiveAt: at(55) }))).toEqual(at(60));
    expect(effectiveExpiry(session({ lastActiveAt: at(10) }))).toEqual(at(30));
  });

  it("throttles activity writes", () => {
    expect(shouldTouch(t0, at(1))).toBe(false);
    expect(shouldTouch(t0, at(1.5))).toBe(true);
    expect(idleCutoff(at(30))).toEqual(at(10));
  });

  it("recognises the same Neon database through its pooled and direct URLs", () => {
    const direct = "postgresql://u:p@ep-cool-1.eu-central-1.aws.neon.tech/neondb?sslmode=require";
    const pooled = "postgresql://u:p@ep-cool-1-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require";
    expect(sameDatabase(direct, pooled)).toBe(true);
    expect(sameDatabase(direct, direct.replace("/neondb", "/escape_demo"))).toBe(false);
    expect(sameDatabase(direct, direct.replace("ep-cool-1", "ep-other-2"))).toBe(false);
    // Unparseable: assume the worst
    expect(sameDatabase("not a url", direct)).toBe(true);
  });
});
