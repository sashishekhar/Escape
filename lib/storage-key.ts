/**
 * localStorage keys for the current identity, so two people on one device never see or replay each
 * other's queued logs, timers or mocks:
 * - a demo: namespaced by the demo's public id (the `escape_demo_ns` cookie, app/actions/demo.ts);
 * - an account: namespaced by a non-secret per-account id (the `escape_ns` cookie, set at login);
 * - neither (older sessions): the original keys ("escape:outbox:v1"…).
 */

const NS_COOKIE = "escape_demo_ns";
const DEMO_PREFIX = "escape:demo:";
export const ACCOUNT_NS_COOKIE = "escape_ns";
const ACCOUNT_PREFIX = "escape:u:";

export function demoNamespace(cookie: string = typeof document === "undefined" ? "" : document.cookie): string | null {
  const match = cookie.match(/(?:^|;\s*)escape_demo_ns=([A-Za-z0-9_-]{12})(?:;|$)/);
  return match ? match[1] : null;
}

export function accountNamespace(cookie: string = typeof document === "undefined" ? "" : document.cookie): string | null {
  const match = cookie.match(/(?:^|;\s*)escape_ns=([A-Za-z0-9_-]{12})(?:;|$)/);
  return match ? match[1] : null;
}

export function storageKey(base: string, ns: string | null = demoNamespace(), account: string | null = accountNamespace()): string {
  const rest = base.replace(/^escape:/, "");
  if (ns) return `${DEMO_PREFIX}${ns}:${rest}`;
  if (account) return `${ACCOUNT_PREFIX}${account}:${rest}`;
  return base;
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
