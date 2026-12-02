import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client";
import { fromDbDate, toDbDate } from "../lib/dates";
import { PROGRAM_START } from "../lib/program";
import { buildSeedItems, newItemOrders, seedUpdate, staleSeedKeys, untouchedStaleKeys } from "./seed-items";

const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }) });

/**
 * `npx prisma db seed`: safe at any time. Existing items get content updates only; new ones are appended.
 * `SEED_SYNC=1 npx prisma db seed`: before you've logged anything, make the backlogs match the seed files
 * exactly: remove syllabus items that were dropped, and reset order and core/bonus to the files.
 * Custom items and job applications are never touched. Refuses once any attempt exists.
 */
async function main() {
  const sync = process.env.SEED_SYNC === "1";
  const seeds = buildSeedItems();
  const ids = new Map<string, string>();

  if (sync) {
    const attempts = await prisma.attempt.count();
    if (attempts > 0) throw new Error(`SEED_SYNC refused: ${attempts} attempts are logged. Run without SEED_SYNC to add new items safely.`);
    const stale = staleSeedKeys(seeds, (await prisma.item.findMany({ select: { key: true } })).map((i) => i.key));
    // Follow-ups first, then parents (afterId is SET NULL on delete anyway); reviews cascade
    const { count } = await prisma.item.deleteMany({ where: { key: { in: stale } } });
    console.log(`SEED_SYNC: removed ${count} dropped syllabus items`, stale);
  }

  const existing = await prisma.item.findMany({ select: { key: true, track: true, order: true } });
  const orders = sync ? new Map<string, number>() : newItemOrders(seeds, existing);

  // Parents come before their follow-ups in each list, so afterKey always resolves.
  // Re-running is safe: existing items only get content updates (seedUpdate), never order/priority/progress.
  for (const { afterKey, ...data } of seeds) {
    const afterId = afterKey ? ids.get(afterKey) ?? null : null;
    const order = orders.get(data.key) ?? data.order;
    const row = await prisma.item.upsert({
      where: { key: data.key },
      create: { ...data, order, afterId },
      // Sync (nothing logged yet) also resets backlog order and core/bonus to the files
      update: sync ? { ...seedUpdate(data), order: data.order, priority: data.priority, afterId } : { ...seedUpdate(data), afterId },
      select: { id: true },
    });
    ids.set(data.key, row.id);
  }

  await prisma.setting.upsert({
    where: { id: 1 },
    create: { id: 1, startDate: toDbDate(PROGRAM_START), lowEnergyDates: [] },
    // A sync runs before anything is logged, so it can also move the start date to PROGRAM_START
    update: sync ? { startDate: toDbDate(PROGRAM_START) } : {},
  });

  if (!sync) {
    // Dropped syllabus items you never touched (open, nothing logged) are removed; the rest are kept
    const rows = await prisma.item.findMany({ select: { key: true, status: true, _count: { select: { attempts: true } } } });
    const untouched = untouchedStaleKeys(seeds, rows.map((r) => ({ key: r.key, status: r.status, attempts: r._count.attempts })));
    if (untouched.length) {
      const { count } = await prisma.item.deleteMany({ where: { key: { in: untouched } } });
      console.log(`Removed ${count} dropped syllabus items you hadn't started:`, untouched);
    }
    // Say what it left behind, so the backlog isn't half-applied silently
    const stale = staleSeedKeys(seeds, (await prisma.item.findMany({ select: { key: true } })).map((i) => i.key));
    if (stale.length) console.warn(`Warning: ${stale.length} items are no longer in the syllabus but were started, so they were kept:`, stale, "Skip them in the Backlog if you don't want them.");
    const setting = await prisma.setting.findUnique({ where: { id: 1 } });
    if (setting && fromDbDate(setting.startDate) !== PROGRAM_START) {
      console.warn(`Warning: start date is ${fromDbDate(setting.startDate)}, the syllabus expects ${PROGRAM_START}. SEED_SYNC=1 updates it.`);
    }
  }

  const counts = await prisma.item.groupBy({ by: ["track"], _count: true });
  console.log("Seeded:", Object.fromEntries(counts.map((c) => [c.track, c._count])));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
