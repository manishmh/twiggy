import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getServerAccount } from "@/lib/server-session";
import { searchRestaurants } from "@/lib/commerce";
import { loadPreferences } from "@/lib/order-history";
import ExploreClient from "@/components/explore-client";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

function num(v: string | string[] | undefined): number | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function str(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() !== "" ? s.trim() : undefined;
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const account = await getServerAccount();
  if (!account) redirect("/login?from=/explore");

  const sp = await searchParams;
  const profile = await prisma.evalUser.findUniqueOrThrow({
    where: { id: account.userId },
    select: { city: true, diet: true, allergens: true },
  });
  const city = str(sp.city) ?? profile.city;
  const cuisine = str(sp.cuisine);
  const diet = str(sp.diet) ?? profile.diet;
  const q = str(sp.q)?.toLowerCase();
  const filters = {
    city,
    cuisine,
    diet,
    minRating: num(sp.rating),
    maxPriceBand: num(sp.band),
    maxEtaMinutes: num(sp.eta),
  };

  const [result, cuisineRows, prefs] = await Promise.all([
    searchRestaurants(account.userId, filters),
    prisma.restaurant.findMany({
      where: { city },
      select: { cuisine: true },
      distinct: ["cuisine"],
      orderBy: { cuisine: "asc" },
    }),
    loadPreferences(account.userId),
  ]);

  if (!result.ok) {
    return (
      <div className="rounded-card border border-line bg-card p-8 text-center shadow-card">
        <h1 className="font-brand text-2xl font-medium">Explore</h1>
        <p role="alert" className="mt-2 text-sm text-clay">
          Could not load restaurants: {result.error.message}
        </p>
      </div>
    );
  }

  let restaurants = result.data;
  if (q) restaurants = restaurants.filter((r) => r.name.toLowerCase().includes(q));

  return (
    <ExploreClient
      city={city}
      cities={CITIES}
      cuisines={cuisineRows.map((r) => r.cuisine)}
      diet={diet}
      restaurants={restaurants}
      prefs={prefs}
      />
  );
}
