// Pre-deploy / post-migration gate: fail unless every app table exists.
// Usage: npm run db:verify  (uses DATABASE_URL from the environment)
// Catches "deployed but never migrated" (P2021) before traffic arrives.
import { prisma } from "../lib/db";

const REQUIRED = [
  "Restaurant",
  "Dish",
  "EvalUser",
  "EvalToken",
  "Cart",
  "CartItem",
  "Confirmation",
  "Order",
  "OrderItem",
];

async function main(): Promise<void> {
  const rows = (await prisma.$queryRawUnsafe(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
  )) as Array<{ table_name: string }>;
  const have = new Set(rows.map((r) => r.table_name));
  const missing = REQUIRED.filter((t) => !have.has(t));
  if (missing.length > 0) {
    console.error(`DB_VERIFY FAILED: missing tables: ${missing.join(", ")}`);
    await prisma.$disconnect();
    process.exit(1);
  }
  console.log(`DB_VERIFY OK: ${REQUIRED.length}/${REQUIRED.length} tables present.`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error("DB_VERIFY FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
