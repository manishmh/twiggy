// Read-only DB inspection: list tables and row counts. Prints no secrets.
import { prisma } from "../lib/db";

async function main(): Promise<void> {
  const tables = (await prisma.$queryRawUnsafe(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`,
  )) as Array<{ table_name: string }>;

  console.log("TABLES:", tables.map((t) => t.table_name).join(", ") || "(none)");

  for (const t of tables.map((x) => x.table_name)) {
    if (!/^[a-z_]+$/i.test(t)) continue;
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT COUNT(*)::int AS c FROM "${t}"`,
    )) as Array<{ c: number }>;
    console.log(`${t}: ${rows[0]?.c ?? "?"} rows`);
  }
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("FAILED", err instanceof Error ? err.message : err);
  process.exit(1);
});
