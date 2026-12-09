import { describe, expect, it } from "vitest";
import { demoEnabled, pickIdentity } from "./identity-rule";

describe("pickIdentity", () => {
  const base = { userValid: false, hasDemoCookie: false, demoOn: true };

  it("a signed-in account wins over a demo cookie", () => {
    expect(pickIdentity({ ...base, userValid: true, hasDemoCookie: true })).toBe("user");
  });
  it("a demo cookie is a demo, never an account", () => {
    expect(pickIdentity({ ...base, hasDemoCookie: true })).toBe("demo");
  });
  it("nothing valid is nobody, even in development", () => {
    expect(pickIdentity(base)).toBe("none");
  });
  it("a demo cookie means nothing when the demo is off", () => {
    expect(pickIdentity({ ...base, hasDemoCookie: true, demoOn: false })).toBe("none");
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
