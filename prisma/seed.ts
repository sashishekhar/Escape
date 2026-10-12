import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client";
import { toDbDate } from "../lib/dates";
import { PROGRAM_START } from "../lib/program";
import { buildSeedItems, newItemOrders, seedUpdate } from "./seed-items";

const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const seeds = buildSeedItems();
  const ids = new Map<string, string>();
  const existing = await prisma.item.findMany({ select: { key: true, track: true, order: true } });
  const orders = newItemOrders(seeds, existing);

  // Parents come before their follow-ups in each list, so afterKey always resolves.
  // Re-running is safe: existing items only get content updates (seedUpdate), never order/priority/progress.
  for (const { afterKey, ...data } of seeds) {
    const afterId = afterKey ? ids.get(afterKey) ?? null : null;
    const order = orders.get(data.key) ?? data.order;
    const row = await prisma.item.upsert({
      where: { key: data.key },
      create: { ...data, order, afterId },
      update: { ...seedUpdate(data), afterId },
      select: { id: true },
    });
    ids.set(data.key, row.id);
  }

  await prisma.setting.upsert({
    where: { id: 1 },
    create: { id: 1, startDate: toDbDate(PROGRAM_START), lowEnergyDates: [] },
    update: {},
  });

  const counts = await prisma.item.groupBy({ by: ["track"], _count: true });
  console.log("Seeded:", Object.fromEntries(counts.map((c) => [c.track, c._count])));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
