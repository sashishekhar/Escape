import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client";
import { toDbDate } from "../lib/dates";
import { PROGRAM_START } from "../lib/program";
import { buildSeedItems } from "./seed-items";

const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const seeds = buildSeedItems();
  const ids = new Map<string, string>();

  // Parents come before their follow-ups in each list, so afterKey always resolves.
  // Re-running is safe: seeds carry no progress fields, so status/completedOn are kept.
  for (const { afterKey, ...data } of seeds) {
    const afterId = afterKey ? ids.get(afterKey) ?? null : null;
    const { key, ...content } = data;
    const row = await prisma.item.upsert({
      where: { key },
      create: { ...data, afterId },
      update: { ...content, afterId },
      select: { id: true },
    });
    ids.set(key, row.id);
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
