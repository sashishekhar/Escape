import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Static guard: user data is only reached through a workspace-scoped client (lib/identity.ts).
 * Fails when new code imports the raw Prisma client, or an action/page skips the identity check.
 */

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
function files(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(join(root, p)).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(f) && !/\.test\.ts$/.test(f) ? [p.replaceAll("\\", "/")] : [];
  });
}
const src = (f: string) => readFileSync(join(root, f), "utf8");
const all = [...files("app"), ...files("components"), ...files("lib")];

/** Allowed to import the raw clients: each one owner-only, demo-only, or the identity layer itself. */
const RAW_CLIENT_ALLOWED = new Set([
  "lib/prisma.ts",
  "lib/identity.ts", // builds the scoped clients
  "app/api/export/route.ts", // owner only, exportBackup filters by workspace
  "app/api/cron/morning/route.ts", // owner only, wraps it in scopedClient(owner)
  "app/api/cron/demo-cleanup/route.ts", // demo database only
  "app/actions/demo.ts", // demo database only (session lifecycle)
  "lib/accounts.ts", // User / Session / RateLimitEvent: not workspace data; workspace rows written with explicit ids
  "app/actions/auth.ts", // sign up / log in / log out, through lib/accounts.ts
  "app/actions/account.ts", // the signed-in user's own account, through lib/accounts.ts
]);

describe("workspace scoping guard", () => {
  it("only the allowed files import the raw Prisma clients", () => {
    const offenders = all.filter((f) => !RAW_CLIENT_ALLOWED.has(f) && /from ["'](@\/lib\/prisma|\.\.?\/prisma)["']/.test(src(f)));
    expect(offenders).toEqual([]);
  });

  it("client components never import server data code", () => {
    const clients = all.filter((f) => /^["']use client["']/.test(src(f).trimStart()));
    // `import type` is erased at build time; only value imports would ship server code to the browser
    const offenders = clients.filter((f) => /^import (?!type )[^;]*from ["']@\/lib\/(prisma|identity|data|today|library|demo\/session)["']/m.test(src(f)));
    expect(offenders).toEqual([]);
  });

  it("every Server Action resolves the caller's identity", () => {
    // auth.ts runs before there's an identity (sign up, log in) or ends it (log out)
    const actions = files("app/actions").filter((f) => f !== "app/actions/auth.ts");
    for (const f of actions) {
      const text = src(f);
      const exported = [...text.matchAll(/export async function (\w+)\(/g)].map((m) => m[1]);
      for (const name of exported) {
        const body = text.slice(text.indexOf(`export async function ${name}(`)).split(/\nexport /)[0];
        expect(/actionScope\(\)|accountScope\(\)|getScope\(\)|return run\(/.test(body), `${f}: ${name} doesn't check identity`).toBe(true);
      }
    }
  });

  it("every page that reads user data resolves the caller's scope", () => {
    const pages = files("app").filter((f) => f.endsWith("page.tsx"));
    for (const f of pages) {
      const text = src(f);
      if (/from "@\/lib\/(data|today|library)"/.test(text) && /\bget[A-Z]\w*\(db/.test(text)) {
        expect(text, f).toMatch(/requirePageScope\(/);
      }
    }
  });

  it("no code queries Item/Attempt/Review/Setting with the raw owner client", () => {
    const offenders = all
      .filter((f) => f !== "lib/prisma.ts")
      .filter((f) => /\bprisma\.(item|attempt|review|setting)\./.test(src(f)));
    expect(offenders.map((f) => relative(".", f))).toEqual([]);
  });
});
