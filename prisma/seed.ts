// Repeatable dataset seed. Upserts by source ID: reruns never duplicate.
// Usage: DATABASE_URL=... DATABASE_URL_UNPOOLED=... npm run seed
import { PrismaClient } from "@prisma/client";
import restaurants from "../twiggy_genie_v1/restaurants.json" with { type: "json" };
import dishes from "../twiggy_genie_v1/dishes.json" with { type: "json" };

const prisma = new PrismaClient();

interface RestaurantRow {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

async function inChunks<T>(items: T[], size: number, fn: (batch: T[]) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) {
    await fn(items.slice(i, i + size));
    console.log(`  ... ${Math.min(i + size, items.length)}/${items.length}`);
  }
}

async function main(): Promise<void> {
  const R = restaurants as unknown as RestaurantRow[];
  const D = dishes as unknown as DishRow[];
  if (R.length !== 120) throw new Error(`expected 120 restaurants, got ${R.length}`);
  if (D.length !== 3000) throw new Error(`expected 3000 dishes, got ${D.length}`);

  console.log(`Upserting ${R.length} restaurants...`);
  await inChunks(R, 60, (batch) =>
    prisma.$transaction(
      batch.map((r) =>
        prisma.restaurant.upsert({
          where: { id: r.id },
          create: {
            id: r.id,
            name: r.name,
            city: r.city,
            cuisine: r.cuisine,
            description: r.description,
            lat: r.lat,
            lng: r.lng,
            rating: r.rating,
            openHours: r.open_hours,
            isOpen: r.is_open,
            priceBand: r.price_band,
          },
          update: {
            name: r.name,
            city: r.city,
            cuisine: r.cuisine,
            description: r.description,
            lat: r.lat,
            lng: r.lng,
            rating: r.rating,
            openHours: r.open_hours,
            isOpen: r.is_open,
            priceBand: r.price_band,
          },
        }),
      ),
    ),
  );

  console.log(`Upserting ${D.length} dishes...`);
  await inChunks(D, 100, (batch) =>
    prisma.$transaction(
      batch.map((d) =>
        prisma.dish.upsert({
          where: { id: d.id },
          create: {
            id: d.id,
            restaurantId: d.restaurant_id,
            name: d.name,
            vegType: d.veg_type,
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens: d.allergens ?? [],
            price: d.price,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
          },
          update: {
            restaurantId: d.restaurant_id,
            name: d.name,
            vegType: d.veg_type,
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens: d.allergens ?? [],
            price: d.price,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
          },
        }),
      ),
    ),
  );

  const counts = await Promise.all([prisma.restaurant.count(), prisma.dish.count()]);
  console.log(`Done. restaurants=${counts[0]} dishes=${counts[1]}`);
}

main()
  .catch((err) => {
    console.error("SEED FAILED", err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
