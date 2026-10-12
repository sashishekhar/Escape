import { describe, expect, it } from "vitest";
import { backupFilename, parseBackup, restoreBackup, type Backup } from "./backup";

const backup = (): Backup => ({
  app: "escape",
  version: 1,
  exportedAt: "2026-10-18T01:30:00.000Z",
  items: [
    { id: "watch", key: "hld:x", afterId: null, title: "Watch: X" },
    { id: "recall", key: "hld:x:recall", afterId: "watch", title: "Recall: X" },
  ],
  attempts: [{ id: "a1", itemId: "watch", reviewId: "r1", doneOn: "2026-10-16T00:00:00.000Z" }],
  reviews: [{ id: "r1", itemId: "watch", dueOn: "2026-10-17T00:00:00.000Z" }],
  settings: [{ id: 1, startDate: "2026-10-13T00:00:00.000Z", lowEnergyDates: [] }],
});

/** Records writes in order, like a Prisma transaction client would receive them. */
function fakeDb(existing = { items: 0, attempts: 0 }) {
  const calls: string[] = [];
  const model = (name: string, count = 0) => ({
    count: async () => count,
    createMany: async ({ data }: { data: unknown[] }) => {
      calls.push(`${name}.createMany(${data.length})`);
      if (name === "item") expect(data.every((d) => (d as { afterId: unknown }).afterId === null)).toBe(true);
      return { count: data.length };
    },
    update: async ({ where, data }: { where: { id: string }; data: { afterId: string } }) => {
      calls.push(`${name}.update(${where.id}→${data.afterId})`);
    },
  });
  const db = { item: model("item", existing.items), attempt: model("attempt", existing.attempts), review: model("review"), setting: model("setting") };
  return { db: db as unknown as Parameters<typeof restoreBackup>[0], calls };
}

describe("backup", () => {
  it("accepts its own export after a JSON round trip", () => {
    const b = backup();
    expect(parseBackup(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });

  it("rejects files that aren't an Escape backup", () => {
    expect(() => parseBackup({ hello: "world" })).toThrow(/Not an Escape v1 backup/);
    expect(() => parseBackup({ ...backup(), version: 2 })).toThrow(/version/);
  });

  it("restores items before their links, and reviews before attempts", async () => {
    const { db, calls } = fakeDb();
    const counts = await restoreBackup(db, backup());
    expect(calls).toEqual([
      "item.createMany(2)",
      "item.update(recall→watch)",
      "review.createMany(1)",
      "attempt.createMany(1)",
      "setting.createMany(1)",
    ]);
    expect(counts).toEqual({ items: 2, attempts: 1, reviews: 1, settings: 1 });
  });

  it("refuses to restore over existing data", async () => {
    const { db, calls } = fakeDb({ items: 260, attempts: 0 });
    await expect(restoreBackup(db, backup())).rejects.toThrow(/isn't empty/);
    expect(calls).toEqual([]);
  });

  it("names files by date", () => {
    expect(backupFilename("2026-10-18")).toBe("escape-backup-2026-10-18.json");
  });
});
