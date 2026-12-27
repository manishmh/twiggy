// Preference memory tests: deterministic fixtures, no database, no model.
import { describe, expect, it } from "vitest";
import { derivePreferences, type OrderHistoryRecord } from "../lib/preferences";

function order(over: Partial<OrderHistoryRecord> & { orderId: string }): OrderHistoryRecord {
  return {
    restaurantId: "R001",
    restaurantName: "Spice House",
    cuisine: "North Indian",
    status: "DELIVERED",
    placedAt: "2026-01-01T10:00:00.000Z",
    items: [],
    ...over,
  };
}

describe("derivePreferences", () => {
  it("reports no history for empty or cancelled-only orders", () => {
    expect(derivePreferences([]).hasHistory).toBe(false);
    const cancelled = derivePreferences([
      order({ orderId: "o1", status: "CANCELLED", items: [{ dishId: "D1", name: "Biryani", qty: 1 }] }),
    ]);
    expect(cancelled.hasHistory).toBe(false);
    expect(cancelled.favoriteDishes).toEqual([]);
  });

  it("counts frequency and keeps the latest order date", () => {
    const prefs = derivePreferences([
      order({ orderId: "o1", items: [{ dishId: "D1", name: "Biryani", qty: 2 }] }),
      order({
        orderId: "o2",
        placedAt: "2026-02-01T10:00:00.000Z",
        items: [
          { dishId: "D1", name: "Biryani", qty: 1 },
          { dishId: "D2", name: "Naan", qty: 1 },
        ],
      }),
    ]);
    expect(prefs.hasHistory).toBe(true);
    expect(prefs.favoriteDishes[0]).toMatchObject({
      dishId: "D1",
      times: 2,
      lastOrdered: "2026-02-01T10:00:00.000Z",
    });
    expect(prefs.favoriteDishes[1]).toMatchObject({ dishId: "D2", times: 1 });
    expect(prefs.favoriteRestaurants).toHaveLength(1);
    expect(prefs.favoriteRestaurants[0]).toMatchObject({ restaurantId: "R001", times: 2 });
    expect(prefs.topCuisines).toEqual([{ cuisine: "North Indian", times: 2 }]);
  });

  it("counts a dish once per order even with duplicate lines", () => {
    const prefs = derivePreferences([
      order({
        orderId: "o1",
        items: [
          { dishId: "D1", name: "Biryani", qty: 1 },
          { dishId: "D1", name: "Biryani", qty: 3 },
        ],
      }),
    ]);
    expect(prefs.favoriteDishes[0].times).toBe(1);
  });

  it("breaks frequency ties by recency and respects the limit", () => {
    const prefs = derivePreferences(
      [
        order({ orderId: "o1", placedAt: "2026-01-01T10:00:00.000Z", items: [{ dishId: "D1", name: "Old", qty: 1 }] }),
        order({ orderId: "o2", placedAt: "2026-03-01T10:00:00.000Z", items: [{ dishId: "D2", name: "New", qty: 1 }] }),
      ],
      1,
    );
    expect(prefs.favoriteDishes).toHaveLength(1);
    expect(prefs.favoriteDishes[0].dishId).toBe("D2");
  });

  it("ranks restaurants and cuisines independently of dishes", () => {
    const prefs = derivePreferences([
      order({
        orderId: "o1",
        restaurantId: "R001",
        restaurantName: "Spice House",
        cuisine: "North Indian",
        items: [{ dishId: "D1", name: "Biryani", qty: 1 }],
      }),
      order({
        orderId: "o2",
        restaurantId: "R002",
        restaurantName: "Dosa Corner",
        cuisine: "South Indian",
        items: [{ dishId: "D9", name: "Masala Dosa", qty: 1 }],
      }),
      order({
        orderId: "o3",
        restaurantId: "R002",
        restaurantName: "Dosa Corner",
        cuisine: "South Indian",
        items: [{ dishId: "D9", name: "Masala Dosa", qty: 2 }],
      }),
    ]);
    expect(prefs.favoriteRestaurants[0]).toMatchObject({ restaurantId: "R002", times: 2 });
    expect(prefs.topCuisines[0]).toEqual({ cuisine: "South Indian", times: 2 });
  });
});
