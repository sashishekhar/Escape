import { describe, expect, it } from "vitest";
import { OUTBOX_KEY } from "./outbox";
import { accountNamespace, clearStaleDemoStorage, demoNamespace, storageKey } from "./storage-key";

function fakeStorage(keys: string[]) {
  const data = new Map(keys.map((k) => [k, "1"]));
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => void data.delete(k),
    keys: () => [...data.keys()],
  };
}

describe("storage keys", () => {
  it("keeps the original keys when there's no namespace", () => {
    expect(storageKey(OUTBOX_KEY, null, null)).toBe("escape:outbox:v1");
  });
  it("keeps each account's data apart, and a demo apart from any account", () => {
    expect(storageKey(OUTBOX_KEY, null, "acct12345678")).toBe("escape:u:acct12345678:outbox:v1");
    expect(storageKey(OUTBOX_KEY, "abcdefghijkl", "acct12345678")).toBe("escape:demo:abcdefghijkl:outbox:v1");
    expect(accountNamespace("x=1; escape_ns=acct12345678")).toBe("acct12345678");
    expect(accountNamespace("escape_ns=bad")).toBeNull();
  });
  it("puts a demo's data under its own namespace", () => {
    expect(storageKey(OUTBOX_KEY, "abcdefghijkl")).toBe("escape:demo:abcdefghijkl:outbox:v1");
    expect(storageKey("escape:timer:item1", "abcdefghijkl")).toBe("escape:demo:abcdefghijkl:timer:item1");
  });
  it("reads the namespace cookie, ignoring anything malformed", () => {
    expect(demoNamespace("a=1; escape_demo_ns=abcdefghijkl; b=2")).toBe("abcdefghijkl");
    expect(demoNamespace("escape_demo_ns=../../x")).toBeNull();
    expect(demoNamespace("")).toBeNull();
  });
  it("clears other demos' data and never the owner's", () => {
    const s = fakeStorage(["escape:outbox:v1", "escape:timer:x", "escape:demo:old123456789:outbox:v1", "escape:demo:abcdefghijkl:outbox:v1"]);
    clearStaleDemoStorage(s, "abcdefghijkl");
    expect(s.keys()).toEqual(["escape:outbox:v1", "escape:timer:x", "escape:demo:abcdefghijkl:outbox:v1"]);
    clearStaleDemoStorage(s, null);
    expect(s.keys()).toEqual(["escape:outbox:v1", "escape:timer:x"]);
  });
});
