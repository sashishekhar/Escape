import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client";
import { fromDbDate, toDbDate } from "../lib/dates";
import { PROGRAM_START } from "../lib/program";
import { isPersonalSeed } from "../lib/starter";
import { buildSeedItems, newItemOrders, seedUpdate, staleSeedKeys, untouchedStaleKeys, type Seed } from "./seed-items";

/** The original owner's workspace (lib/workspace.ts OWNER_WORKSPACE_ID): the full syllabus, personal parts included */
const workspaceId = "owner";

const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }) });

/**
 * `npx prisma db seed`: safe at any time. Existing items get content updates only; new ones are appended.
 * `SEED_SYNC=1 npx prisma db seed`: before you've logged anything, make the backlogs match the seed files
 * exactly: remove syllabus items that were dropped, and reset order and core/bonus to the files.
 * Custom items and job applications are never touched. Refuses once any attempt exists. (Owner only.)
 *
 * Every other account gets the same content refresh for its generic syllabus (lib/starter.ts): changed
 * text and links, new items appended, dropped items removed only if never touched. Their order,
 * bonus/core choices, progress and plan-dated career tasks are theirs and never touched.
 * Refuses to run against the demo database (its workspaces belong to demo sessions, not accounts).
 */
async function main() {
  const demoWorkspaces = await prisma.workspace.count({ where: { id: { not: workspaceId }, user: { is: null } } });
  const demoSessions = await prisma.demoSession.count();
  if (demoWorkspaces > 0 || demoSessions > 0) throw new Error("This looks like the demo database (it has demo workspaces). The seed is for the live database only.");
  await prisma.workspace.upsert({ where: { id: workspaceId }, create: { id: workspaceId }, update: {} });

  const sync = process.env.SEED_SYNC === "1";
  const seeds = buildSeedItems();
  const ids = new Map<string, string>();

  if (sync) {
    const attempts = await prisma.attempt.count({ where: { workspaceId } });
    if (attempts > 0) throw new Error(`SEED_SYNC refused: ${attempts} attempts are logged. Run without SEED_SYNC to add new items safely.`);
    const stale = staleSeedKeys(seeds, (await prisma.item.findMany({ where: { workspaceId }, select: { key: true } })).map((i) => i.key));
    // Follow-ups first, then parents (afterId is SET NULL on delete anyway); reviews cascade
    const { count } = await prisma.item.deleteMany({ where: { workspaceId, key: { in: stale } } });
    console.log(`SEED_SYNC: removed ${count} dropped syllabus items`, stale);
  }

  const existing = await prisma.item.findMany({ where: { workspaceId }, select: { key: true, track: true, order: true } });
  const orders = sync ? new Map<string, number>() : newItemOrders(seeds, existing);

  // Parents come before their follow-ups in each list, so afterKey always resolves.
  // Re-running is safe: existing items only get content updates (seedUpdate), never order/priority/progress.
  for (const { afterKey, ...data } of seeds) {
    const afterId = afterKey ? ids.get(afterKey) ?? null : null;
    const order = orders.get(data.key) ?? data.order;
    const row = await prisma.item.upsert({
      where: { workspaceId_key: { workspaceId, key: data.key } },
      create: { ...data, workspaceId, order, afterId },
      // Sync (nothing logged yet) also resets backlog order and core/bonus to the files
      update: sync ? { ...seedUpdate(data), order: data.order, priority: data.priority, afterId } : { ...seedUpdate(data), afterId },
      select: { id: true },
    });
    ids.set(data.key, row.id);
  }

  await prisma.setting.upsert({
    where: { workspaceId },
    create: { workspaceId, startDate: toDbDate(PROGRAM_START), lowEnergyDates: [] },
    // A sync runs before anything is logged, so it can also move the start date to PROGRAM_START
    update: sync ? { startDate: toDbDate(PROGRAM_START) } : {},
  });

  if (!sync) {
    // Dropped syllabus items you never touched (open, nothing logged) are removed; the rest are kept
    const rows = await prisma.item.findMany({ where: { workspaceId }, select: { key: true, status: true, _count: { select: { attempts: true } } } });
    const untouched = untouchedStaleKeys(seeds, rows.map((r) => ({ key: r.key, status: r.status, attempts: r._count.attempts })));
    if (untouched.length) {
      const { count } = await prisma.item.deleteMany({ where: { workspaceId, key: { in: untouched } } });
      console.log(`Removed ${count} dropped syllabus items you hadn't started:`, untouched);
    }
    // Say what it left behind, so the backlog isn't half-applied silently
    const stale = staleSeedKeys(seeds, (await prisma.item.findMany({ where: { workspaceId }, select: { key: true } })).map((i) => i.key));
    if (stale.length) console.warn(`Warning: ${stale.length} items are no longer in the syllabus but were started, so they were kept:`, stale, "Skip them in the Backlog if you don't want them.");
    const setting = await prisma.setting.findUnique({ where: { workspaceId } });
    if (setting && fromDbDate(setting.startDate) !== PROGRAM_START) {
      console.warn(`Warning: start date is ${fromDbDate(setting.startDate)}, the syllabus expects ${PROGRAM_START}. SEED_SYNC=1 updates it.`);
    }
  }

  const counts = await prisma.item.groupBy({ by: ["track"], where: { workspaceId }, _count: true });
  console.log("Seeded the owner:", Object.fromEntries(counts.map((c) => [c.track, c._count])));

  await refreshAccounts(seeds);
}

/** The generic syllabus in every other account's workspace: content updates, new items, untouched drops. */
async function refreshAccounts(all: Seed[]) {
  const accounts = await prisma.user.findMany({ where: { workspaceId: { not: workspaceId } }, select: { workspaceId: true } });
  if (!accounts.length) return;
  const ids = accounts.map((a) => a.workspaceId);

  // Same as lib/starter.ts buildWorkspaceItems: no personal items, nor follow-ups of one
  const seeds: Seed[] = [];
  const kept = new Set<string>();
  for (const seed of all) {
    if (isPersonalSeed(seed) || (seed.afterKey && !kept.has(seed.afterKey))) continue;
    seeds.push(seed);
    kept.add(seed.key);
  }

  // Content: one statement per item across every account (availableOn is per-account, so it's left alone)
  for (const seed of seeds) {
    const { availableOn: _dated, ...content } = seedUpdate(seed);
    void _dated;
    await prisma.item.updateMany({ where: { workspaceId: { in: ids }, key: seed.key }, data: content });
  }

  let added = 0;
  let removed = 0;
  for (const ws of ids) {
    const existing = await prisma.item.findMany({
      where: { workspaceId: ws },
      select: { id: true, key: true, track: true, order: true, status: true, _count: { select: { attempts: true } } },
    });
    const idOf = new Map(existing.map((e) => [e.key, e.id]));
    const orders = newItemOrders(seeds, existing);
    const missing = seeds.filter((s) => !idOf.has(s.key));
    for (const s of missing) idOf.set(s.key, randomUUID());
    if (missing.length) {
      await prisma.item.createMany({
        data: missing.map(({ afterKey, ...s }) => ({ ...s, id: idOf.get(s.key)!, workspaceId: ws, order: orders.get(s.key) ?? s.order, afterId: afterKey ? idOf.get(afterKey) ?? null : null })),
      });
      added += missing.length;
    }
    const untouched = untouchedStaleKeys(seeds, existing.map((e) => ({ key: e.key, status: e.status, attempts: e._count.attempts })));
    if (untouched.length) removed += (await prisma.item.deleteMany({ where: { workspaceId: ws, key: { in: untouched } } })).count;
  }
  console.log(`Refreshed ${ids.length} other account${ids.length === 1 ? "" : "s"}: ${added} items added, ${removed} dropped items removed.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
