// Preference memory from the user's own order history. Pure functions over
// stored orders — no vector DB, no background jobs, no model calls.
// Cancelled orders never count as preferences.
export interface OrderHistoryItem {
  dishId: string;
  name: string;
  qty: number;
}

export interface OrderHistoryRecord {
  orderId: string;
  restaurantId: string;
  restaurantName: string;
  cuisine: string;
  status: string;
  placedAt: string; // ISO timestamp
  items: OrderHistoryItem[];
}

export interface FavoriteDish {
  dishId: string;
  name: string;
  restaurantId: string;
  restaurantName: string;
  times: number;
  lastOrdered: string;
}

export interface FavoriteRestaurant {
  restaurantId: string;
  restaurantName: string;
  cuisine: string;
  times: number;
  lastOrdered: string;
}

export interface TopCuisine {
  cuisine: string;
  times: number;
}

export interface Preferences {
  hasHistory: boolean;
  favoriteDishes: FavoriteDish[];
  favoriteRestaurants: FavoriteRestaurant[];
  topCuisines: TopCuisine[];
}

function rank<T extends { times: number; lastOrdered: string }>(rows: Map<string, T>, limit: number): T[] {
  return [...rows.values()]
    .sort((a, b) => b.times - a.times || (a.lastOrdered < b.lastOrdered ? 1 : -1))
    .slice(0, limit);
}

/**
 * Derive per-user preferences from real order records. Every candidate the
 * UI offers must still pass the live cart rules (open, diet, allergen)
 * when the user acts on it — these lists are suggestions, not permissions.
 */
export function derivePreferences(orders: OrderHistoryRecord[], limit = 5): Preferences {
  const valid = orders.filter((o) => o.status !== "CANCELLED" && Array.isArray(o.items) && o.items.length > 0);
  if (valid.length === 0) {
    return { hasHistory: false, favoriteDishes: [], favoriteRestaurants: [], topCuisines: [] };
  }
  const dishes = new Map<string, FavoriteDish>();
  const restaurants = new Map<string, FavoriteRestaurant>();
  const cuisines = new Map<string, TopCuisine>();
  for (const o of valid) {
    const seen = new Set<string>();
    for (const i of o.items) {
      if (!i?.dishId || seen.has(i.dishId)) continue;
      seen.add(i.dishId);
      const prev = dishes.get(i.dishId);
      dishes.set(i.dishId, {
        dishId: i.dishId,
        name: i.name,
        restaurantId: o.restaurantId,
        restaurantName: o.restaurantName,
        times: (prev?.times ?? 0) + 1,
        lastOrdered: !prev || o.placedAt > prev.lastOrdered ? o.placedAt : prev.lastOrdered,
      });
    }
    const r = restaurants.get(o.restaurantId);
    restaurants.set(o.restaurantId, {
      restaurantId: o.restaurantId,
      restaurantName: o.restaurantName,
      cuisine: o.cuisine,
      times: (r?.times ?? 0) + 1,
      lastOrdered: !r || o.placedAt > r.lastOrdered ? o.placedAt : r.lastOrdered,
    });
    if (o.cuisine) {
      const c = cuisines.get(o.cuisine);
      cuisines.set(o.cuisine, { cuisine: o.cuisine, times: (c?.times ?? 0) + 1 });
    }
  }
  return {
    hasHistory: true,
    favoriteDishes: rank(dishes, limit),
    favoriteRestaurants: rank(restaurants, limit),
    topCuisines: [...cuisines.values()].sort((a, b) => b.times - a.times).slice(0, limit),
  };
}
