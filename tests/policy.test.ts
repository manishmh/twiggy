import { describe, expect, it } from "vitest";
import {
  dietAllows,
  hasAllergenConflict,
  isHighValue,
  isValidDiet,
  withinBudget,
} from "../lib/policy";
import { cartHash } from "../lib/commerce";
import { etaMinutes, haversineKm, travelMinutes } from "../lib/geo";

describe("diet rules", () => {
  const veg = { vegType: "veg", jainFriendly: false, allergens: [] as string[] };
  const jainDish = { vegType: "veg", jainFriendly: true, allergens: [] as string[] };
  const egg = { vegType: "egg", jainFriendly: false, allergens: [] as string[] };
  const nonveg = { vegType: "nonveg", jainFriendly: false, allergens: [] as string[] };

  it("veg allows only veg", () => {
    expect(dietAllows("veg", veg)).toBe(true);
    expect(dietAllows("veg", egg)).toBe(false);
    expect(dietAllows("veg", nonveg)).toBe(false);
  });
  it("jain requires the jain flag", () => {
    expect(dietAllows("jain", jainDish)).toBe(true);
    expect(dietAllows("jain", veg)).toBe(false);
    expect(dietAllows("jain", nonveg)).toBe(false);
  });
  it("eggetarian allows veg and egg, not meat", () => {
    expect(dietAllows("eggetarian", veg)).toBe(true);
    expect(dietAllows("eggetarian", egg)).toBe(true);
    expect(dietAllows("eggetarian", nonveg)).toBe(false);
  });
  it("nonveg allows everything; unknown diet denies", () => {
    expect(dietAllows("nonveg", nonveg)).toBe(true);
    expect(dietAllows("keto", veg)).toBe(false);
    expect(isValidDiet("carnivore")).toBe(false);
  });
});

describe("allergen rules", () => {
  it("matches case-insensitively", () => {
    expect(hasAllergenConflict(["Peanut"], ["peanut"])).toBe(true);
    expect(hasAllergenConflict(["peanut"], ["dairy"])).toBe(false);
    expect(hasAllergenConflict([], ["peanut"])).toBe(false);
  });
});

describe("budget and high-value rules", () => {
  it("no budget means no cap", () => {
    expect(withinBudget(99999, null)).toBe(true);
    expect(withinBudget(99999, undefined)).toBe(true);
  });
  it("enforces caps and the 2000 threshold", () => {
    expect(withinBudget(300, 300)).toBe(true);
    expect(withinBudget(301, 300)).toBe(false);
    expect(isHighValue(2000)).toBe(false);
    expect(isHighValue(2001)).toBe(true);
  });
});

describe("cart snapshot hash", () => {
  const lines = [
    { dishId: "D0002", qty: 1, unitPrice: 100 },
    { dishId: "D0001", qty: 2, unitPrice: 200 },
  ];
  it("is order-independent but content-sensitive", () => {
    const a = cartHash("R001", lines);
    const b = cartHash("R001", [...lines].reverse());
    expect(a).toBe(b);
    expect(cartHash("R001", [{ ...lines[0], qty: 2 }, lines[1]])).not.toBe(a);
    expect(cartHash("R001", [{ ...lines[0], unitPrice: 101 }, lines[1]])).not.toBe(a);
    expect(cartHash("R002", lines)).not.toBe(a);
  });
});

describe("geo and ETA", () => {
  it("haversine is sane for Bengaluru scale", () => {
    const d = haversineKm({ lat: 12.9716, lng: 77.5946 }, { lat: 13.04221, lng: 77.61355 });
    expect(d).toBeGreaterThan(5);
    expect(d).toBeLessThan(15);
  });
  it("travel has a 5-minute floor", () => {
    expect(travelMinutes(0)).toBe(5);
    expect(travelMinutes(10)).toBe(30);
  });
  it("ETA adds slowest prep plus travel", () => {
    const eta = etaMinutes([10, 30], { lat: 12.97, lng: 77.59 }, { lat: 12.97, lng: 77.59 });
    expect(eta).toBe(35);
  });
});
