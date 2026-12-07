/**
 * localStorage keys for the current identity. The owner's keys are unchanged ("escape:outbox:v1"…), so
 * existing queued logs keep working. In a demo they're namespaced by the demo's public id (the
 * `escape_demo_ns` cookie, set by app/actions/demo.ts), so a demo can never replay the owner's queued logs,
 * or the owner a demo's, on a shared device.
 */

const NS_COOKIE = "escape_demo_ns";
const DEMO_PREFIX = "escape:demo:";

export function demoNamespace(cookie: string = typeof document === "undefined" ? "" : document.cookie): string | null {
  const match = cookie.match(/(?:^|;\s*)escape_demo_ns=([A-Za-z0-9_-]{12})(?:;|$)/);
  return match ? match[1] : null;
}

export function storageKey(base: string, ns: string | null = demoNamespace()): string {
  return ns ? `${DEMO_PREFIX}${ns}:${base.replace(/^escape:/, "")}` : base;
}

/** Removes local data of demos other than the current one (ended, expired or reset elsewhere). */
export function clearStaleDemoStorage(storage: Pick<Storage, "length" | "key" | "removeItem"> | null, ns: string | null = demoNamespace()) {
  if (!storage) return;
  const keep = ns ? `${DEMO_PREFIX}${ns}:` : null;
  const stale: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith(DEMO_PREFIX) && (!keep || !k.startsWith(keep))) stale.push(k);
  }
  stale.forEach((k) => storage.removeItem(k));
}

/** Drops all of the current demo's local data (on reset, the starter's ids are all new). */
export function clearCurrentDemoStorage(storage: Pick<Storage, "length" | "key" | "removeItem"> | null) {
  clearStaleDemoStorage(storage, null);
}

export const NS_COOKIE_NAME = NS_COOKIE;
