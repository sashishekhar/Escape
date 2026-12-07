import { describe, expect, it } from "vitest";
import { demoEnabled, pickIdentity } from "./identity-rule";

describe("pickIdentity", () => {
  const base = { authOn: true, ownerValid: false, hasDemoCookie: false, demoOn: true };

  it("owner session wins over a demo cookie", () => {
    expect(pickIdentity({ ...base, ownerValid: true, hasDemoCookie: true })).toBe("owner");
  });
  it("a demo cookie is a demo, never the owner", () => {
    expect(pickIdentity({ ...base, hasDemoCookie: true })).toBe("demo");
  });
  it("nothing valid is nobody", () => {
    expect(pickIdentity(base)).toBe("none");
  });
  it("a demo cookie means nothing when the demo is off", () => {
    expect(pickIdentity({ ...base, hasDemoCookie: true, demoOn: false })).toBe("none");
  });
  it("dev without a password is the owner, unless trying the demo", () => {
    expect(pickIdentity({ ...base, authOn: false })).toBe("owner");
    expect(pickIdentity({ ...base, authOn: false, hasDemoCookie: true })).toBe("demo");
  });
});

describe("demoEnabled", () => {
  const live = "postgresql://u:p@ep-live.neon.tech/neondb";
  it("needs its own database", () => {
    expect(demoEnabled({ DATABASE_URL: live })).toBe(false);
    expect(demoEnabled({ DATABASE_URL: live, DEMO_DATABASE_URL: live })).toBe(false);
    expect(demoEnabled({ DATABASE_URL: live, DEMO_DATABASE_URL: live.replace("ep-live", "ep-live-pooler") })).toBe(false);
    expect(demoEnabled({ DATABASE_URL: live, DEMO_DATABASE_URL: "postgresql://u:p@ep-demo.neon.tech/neondb" })).toBe(true);
  });
});
