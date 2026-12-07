import { describe, expect, it } from "vitest";
import { hashDemoToken, hashIp, isWellFormedNamespace, isWellFormedToken, newDemoToken, newNamespace } from "./token";

describe("demo tokens", () => {
  it("are 256-bit random base64url strings, never repeated", () => {
    const tokens = new Set(Array.from({ length: 500 }, newDemoToken));
    expect(tokens.size).toBe(500);
    for (const t of tokens) expect(isWellFormedToken(t)).toBe(true);
  });

  it("rejects anything else before touching the database", () => {
    for (const bad of [undefined, null, "", "short", "x".repeat(44), `${"a".repeat(42)}=`, `${"a".repeat(42)}/`, " ".repeat(43)]) {
      expect(isWellFormedToken(bad as string)).toBe(false);
    }
  });

  it("stores a hash that can't be confused with the token", () => {
    const t = newDemoToken();
    const h = hashDemoToken(t);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain(t);
    expect(hashDemoToken(t)).toBe(h);
    expect(hashDemoToken(newDemoToken())).not.toBe(h);
  });

  it("hashes IPs with a key, so the stored value doesn't reveal the address", () => {
    expect(hashIp("203.0.113.7", "k1")).toBe(hashIp("203.0.113.7", "k1"));
    expect(hashIp("203.0.113.7", "k1")).not.toBe(hashIp("203.0.113.7", "k2"));
    expect(hashIp("203.0.113.7", "k1")).not.toContain("203");
  });

  it("namespaces are public, random and well formed", () => {
    const ns = newNamespace();
    expect(isWellFormedNamespace(ns)).toBe(true);
    expect(newNamespace()).not.toBe(ns);
  });
});
