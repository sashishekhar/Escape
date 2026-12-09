import { describe, expect, it } from "vitest";
import { PASSWORD_MIN, hashPassword, normalizeEmail, passwordProblem, verifyPassword } from "./password";

describe("password hashing", () => {
  it("verifies the right password and nothing else", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[\w-]+\$[\w-]+$/);
    expect(hash).not.toContain("correct horse");
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("correct horse battery ", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same password here")).not.toBe(await hashPassword("same password here"));
  });

  it("refuses a missing or malformed hash (unknown email) without throwing", async () => {
    expect(await verifyPassword("anything at all", null)).toBe(false);
    expect(await verifyPassword("anything at all", undefined)).toBe(false);
    expect(await verifyPassword("anything at all", "plain-text")).toBe(false);
    expect(await verifyPassword("anything at all", "scrypt$99999999$8$1$AAAA$AAAA")).toBe(false);
  });

  it("treats unicode look-alikes the same (NFKC)", async () => {
    const hash = await hashPassword("ｐａｓｓｗｏｒｄ１２３４");
    expect(await verifyPassword("password1234", hash)).toBe(true);
  });
});

describe("password policy", () => {
  it("needs a long enough password that isn't the email", () => {
    expect(passwordProblem("short", "a@b.co")).toMatch(String(PASSWORD_MIN));
    expect(passwordProblem("x".repeat(201), "a@b.co")).toMatch(/at most/);
    expect(passwordProblem("Me@Example.com", "me@example.com ")).toMatch(/email/);
    expect(passwordProblem("a long enough passphrase", "me@example.com")).toBeNull();
  });

  it("normalises emails", () => {
    expect(normalizeEmail("  Me@Example.COM ")).toBe("me@example.com");
  });
});
