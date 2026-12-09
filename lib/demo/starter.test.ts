import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSeedItems } from "../../prisma/seed-items";
import { addDays } from "../dates";
import { APPLICATION_KIND } from "../pipeline";
import { DEMO_START_DAYS_AGO, buildStarter, isPersonalSeed } from "./starter";

const today = "2026-12-07";
let n = 0;
const counter = () => `id-${++n}`;
const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : null);

describe("demo starter workspace", () => {
  const s = buildStarter("ws-1", today, counter);

  it("carries the workspace on every row", () => {
    for (const rows of [s.items, s.attempts, s.reviews]) for (const r of rows) expect(r.workspaceId).toBe("ws-1");
    expect(s.setting.workspaceId).toBe("ws-1");
  });

  it("leaves out everything about the owner", () => {
    expect(s.items.some((i) => isPersonalSeed({ ...i, url: i.url ?? null }) && !/^(demo:|career:generic:)/.test(i.key))).toBe(false);
    const careerSeedTitles = buildSeedItems()
      .filter((x) => x.track === "CAREER")
      .map((x) => x.title);
    expect(s.items.filter((i) => careerSeedTitles.includes(i.title))).toEqual([]);
    expect(s.items.some((i) => /walkthrough/i.test(`${i.key} ${i.url ?? ""}`))).toBe(false);
    // Nothing from the owner's career plan text either
    const text = JSON.stringify(s);
    expect(text).not.toMatch(/electrical/i);
  });

  it("keeps the public curriculum", () => {
    const tracks = new Set(s.items.map((i) => i.track));
    expect([...tracks].sort()).toEqual(["AI", "CAREER", "DSA", "HLD", "LLD", "WEBDEV"]);
    expect(s.items.filter((i) => i.track === "DSA").length).toBeGreaterThan(100);
  });

  it("links follow-ups only to items in the same workspace, parents first", () => {
    const pos = new Map(s.items.map((i, k) => [i.id, k]));
    for (const i of s.items) if (i.afterId) expect(pos.get(i.afterId)).toBeLessThan(pos.get(i.id)!);
    expect(new Set(s.items.map((i) => i.key)).size).toBe(s.items.length);
  });

  it("has fictional progress: done items, notes, due reviews, applications", () => {
    const done = s.items.filter((i) => i.status === "DONE");
    expect(done.length).toBeGreaterThanOrEqual(20);
    // A follow-up is only done if its parent is
    const doneIds = new Set(done.map((i) => i.id));
    for (const i of done) if (i.afterId) expect(doneIds.has(i.afterId)).toBe(true);
    expect(s.attempts.length).toBe(done.length);
    expect(s.attempts.some((a) => a.note)).toBe(true);
    expect(s.reviews.some((r) => iso(r.dueOn)! <= today)).toBe(true);
    expect(s.reviews.some((r) => iso(r.dueOn)! > today)).toBe(true);
    const apps = s.items.filter((i) => i.kind === APPLICATION_KIND);
    expect(apps.map((a) => a.title)).toEqual(["Lumenfield Labs · Frontend Engineer", "Quarrybyte · Full-stack Developer", "Bluefin Health · Software Engineer"]);
    // No interview today, so Today shows the normal plan
    expect(apps.some((a) => iso(a.availableOn) === today)).toBe(false);
  });

  it("dates everything in the past, relative to the day it's built", () => {
    expect(iso(s.setting.startDate)).toBe(addDays(today, -DEMO_START_DAYS_AGO));
    for (const a of s.attempts) {
      expect(iso(a.doneOn)! < today).toBe(true);
      expect(iso(a.doneOn)! > addDays(today, -DEMO_START_DAYS_AGO)).toBe(true);
    }
  });

  it("is the same content every time, with fresh ids", () => {
    const again = buildStarter("ws-2", today);
    const IDS = ["id", "workspaceId", "itemId", "afterId"];
    const strip = (rows: object[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !IDS.includes(k))));
    expect(strip(again.items)).toEqual(strip(s.items));
    expect(strip(again.attempts)).toEqual(strip(s.attempts));
    expect(strip(again.reviews)).toEqual(strip(s.reviews));
    const ids = new Set(s.items.map((i) => i.id));
    expect(again.items.some((i) => ids.has(i.id))).toBe(false);
  });

  it("never reads the database", () => {
    const src = readFileSync(new URL("./starter.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/from "\.\.\/prisma"|getDemoPrisma|lib\/prisma/);
  });
});
