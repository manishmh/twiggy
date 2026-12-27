// Server-side order history projections shared by Explore (personalised
// suggestions) and Genie ("your usual" + live status banner). Pure reads over
// the owning user's orders; no bypass of commerce or policy rules.
import { prisma } from "./db";
import { statusAt } from "./commerce";
import { derivePreferences, type OrderHistoryRecord, type Preferences } from "./preferences";

export const EMPTY_PREFERENCES: Preferences = {
  hasHistory: false,
  favoriteDishes: [],
  favoriteRestaurants: [],
  topCuisines: [],
};

export async function loadOrderHistoryRecords(userId: string): Promise<OrderHistoryRecord[]> {
  const history = await prisma.order.findMany({
    where: { userId },
    include: { items: { select: { dishId: true, nameSnapshot: true, qty: true } } },
    orderBy: { placedAt: "desc" },
    take: 50,
  });
  const names = new Map(
    (
      await prisma.restaurant.findMany({
        where: { id: { in: [...new Set(history.map((o) => o.restaurantId))] } },
        select: { id: true, name: true, cuisine: true },
      })
    ).map((r) => [r.id, r] as const),
  );
  return history.map((o) => ({
    orderId: o.id,
    restaurantId: o.restaurantId,
    restaurantName: names.get(o.restaurantId)?.name ?? "Restaurant",
    cuisine: names.get(o.restaurantId)?.cuisine ?? "",
    status: o.status === "CANCELLED" ? "CANCELLED" : statusAt(o.placedAt),
    placedAt: o.placedAt.toISOString(),
    items: o.items.map((i) => ({ dishId: i.dishId, name: i.nameSnapshot, qty: i.qty })),
  }));
}

export async function loadPreferences(userId: string): Promise<Preferences> {
  return derivePreferences(await loadOrderHistoryRecords(userId));
}

export interface ActiveOrderCard {
  orderId: string;
  status: string;
  restaurantName: string;
  etaMinutes: number | null;
  placedAt: string;
}

/** Orders still in flight, with the same lazy lifecycle used by /api/orders/[id]/events. */
export async function loadActiveOrders(userId: string): Promise<ActiveOrderCard[]> {
  const rows = await prisma.order.findMany({
    where: { userId, status: { not: "CANCELLED" } },
    orderBy: { placedAt: "desc" },
    take: 5,
    select: { id: true, restaurantId: true, etaMinutes: true, placedAt: true, status: true },
  });
  const live = rows
    .map((o) => ({ ...o, current: statusAt(o.placedAt) }))
    .filter((o) => !["DELIVERED", "CANCELLED"].includes(o.current));
  if (live.length === 0) return [];
  const names = new Map(
    (
      await prisma.restaurant.findMany({
        where: { id: { in: [...new Set(live.map((o) => o.restaurantId))] } },
        select: { id: true, name: true },
      })
    ).map((r) => [r.id, r.name] as const),
  );
  return live.map((o) => ({
    orderId: o.id,
    status: o.current,
    restaurantName: names.get(o.restaurantId) ?? "Restaurant",
    etaMinutes: o.etaMinutes,
    placedAt: o.placedAt.toISOString(),
  }));
}
