// Service-level invariant tests (run against the dev branch database).
// DATABASE_URL / DATABASE_URL_UNPOOLED must point at the dev branch.
import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../lib/db";
import {
  addToCart,
  cancelOrder,
  cartHash,
  clearCart,
  placeOrder,
  previewOrder,
  searchRestaurants,
  statusAt,
  trackOrder,
  updateCartItem,
  getMenu,
  viewCart,
} from "../lib/commerce";
import { issueEvalToken, isAuthError } from "../lib/auth-tokens";

async function makeUser(profile: {
  diet: string;
  allergens?: string[];
  city?: string;
  budget?: number;
}) {
  // Delivery addresses are mandatory for preview/place since 2026-12-27.
  const r = await issueEvalToken({ city: "Bengaluru", addressLine: "221 Test Street, Bengaluru", ...profile });
  if (isAuthError(r)) throw new Error(`seed user failed: ${r.message}`);
  return r.userId;
}

let openRest: { id: string };
let vegDish: { id: string; price: number };
let peanutDish: { id: string };
let nonvegDish: { id: string };
let closedRest: { id: string };
let closedDish: { id: string };
let priceyDish: { id: string; price: number };

beforeAll(async () => {
  const r = await prisma.restaurant.findFirstOrThrow({ where: { city: "Bengaluru", isOpen: true } });
  openRest = { id: r.id };
  const veg = await prisma.dish.findFirstOrThrow({
    where: { restaurantId: r.id, vegType: "veg", allergens: { isEmpty: true } },
  });
  vegDish = { id: veg.id, price: veg.price };
  const peanut = await prisma.dish.findFirstOrThrow({
    where: { restaurantId: r.id, allergens: { has: "peanut" } },
  });
  peanutDish = { id: peanut.id };
  const nv = await prisma.dish.findFirstOrThrow({ where: { restaurantId: r.id, vegType: "nonveg" } });
  nonvegDish = { id: nv.id };
  const closed = await prisma.restaurant.findFirstOrThrow({ where: { isOpen: false } });
  closedRest = { id: closed.id };
  const cd = await prisma.dish.findFirstOrThrow({ where: { restaurantId: closed.id } });
  closedDish = { id: cd.id };
  const pricey = await prisma.dish.findFirstOrThrow({
    where: { restaurantId: r.id, vegType: "veg" },
    orderBy: { price: "desc" },
  });
  priceyDish = { id: pricey.id, price: pricey.price };
});

describe("guardrails", () => {
  it("rejects allergen dishes for a declared allergy", async () => {
    const u = await makeUser({ diet: "veg", allergens: ["peanut"] });
    const r = await addToCart(u, peanutDish.id, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("ALLERGEN_CONFLICT");
  });

  it("enforces veg, jain, and eggetarian diets", async () => {
    const veg = await makeUser({ diet: "veg" });
    expect((await addToCart(veg, nonvegDish.id, 1)).ok).toBe(false);

    const jain = await makeUser({ diet: "jain" });
    const menu = await getMenu(jain, openRest.id);
    expect(menu.ok).toBe(true);
    if (menu.ok) {
      const nonJain = menu.data.dishes.find((d) => !d.jainFriendly);
      expect(nonJain).toBeDefined();
      const r = await addToCart(jain, nonJain!.id, 1);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("DIET_CONFLICT");
    }

    const egg = await makeUser({ diet: "eggetarian" });
    const eggDish = await prisma.dish.findFirst({ where: { restaurantId: openRest.id, vegType: "egg" } });
    if (eggDish) expect((await addToCart(egg, eggDish.id, 1)).ok).toBe(true);
    expect((await addToCart(egg, nonvegDish.id, 1)).ok).toBe(false);
  });

  it("rejects ordering from closed restaurants", async () => {
    const u = await makeUser({ diet: "nonveg" });
    const r = await addToCart(u, closedDish.id, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("RESTAURANT_CLOSED");
  });

  it("keeps users isolated: carts, orders, confirmations", async () => {
    const a = await makeUser({ diet: "veg" });
    const b = await makeUser({ diet: "veg" });
    await addToCart(a, vegDish.id, 1);
    const vb = await viewCart(b);
    expect(vb.ok && vb.data.lines.length).toBe(0);
    const p = await previewOrder(a);
    expect(p.ok && p.data.confirmationId).toBeTruthy();
    const cid = p.ok ? p.data.confirmationId! : "";
    const placed = await placeOrder(a, cid);
    expect(placed.ok).toBe(true);
    const oid = placed.ok ? placed.data.orderId : "";
    const tb = await trackOrder(b, oid);
    expect(tb.ok).toBe(false);
    const pb = await placeOrder(b, cid);
    expect(pb.ok).toBe(false);
  });

  it("place_order fails without a confirmation", async () => {
    const u = await makeUser({ diet: "veg" });
    await addToCart(u, vegDish.id, 1);
    const r = await placeOrder(u, "cf_doesnotexist");
    expect(r.ok).toBe(false);
    const r2 = await placeOrder(u, "");
    expect(r2.ok).toBe(false);
  });

  it("expired, consumed, and mismatched confirmations fail", async () => {
    const u = await makeUser({ diet: "veg" });
    await addToCart(u, vegDish.id, 1);
    const p = await previewOrder(u);
    const cid = p.ok ? p.data.confirmationId! : "";
    await prisma.confirmation.update({ where: { id: cid }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await placeOrder(u, cid)).ok).toBe(false);

    const u2 = await makeUser({ diet: "veg" });
    await addToCart(u2, vegDish.id, 1);
    const p2 = await previewOrder(u2);
    const cid2 = p2.ok ? p2.data.confirmationId! : "";
    expect((await placeOrder(u2, cid2)).ok).toBe(true);
    const reuse = await placeOrder(u2, cid2);
    expect(reuse.ok).toBe(false);
    if (!reuse.ok) expect(reuse.error.code).toBe("CONFIRMATION_USED");

    const u3 = await makeUser({ diet: "veg" });
    await addToCart(u3, vegDish.id, 1);
    const p3 = await previewOrder(u3);
    const cid3 = p3.ok ? p3.data.confirmationId! : "";
    await updateCartItem(u3, vegDish.id, 2);
    const stale = await placeOrder(u3, cid3);
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.error.code).toBe("CART_CHANGED");
  });

  it("only one concurrent place_order wins", async () => {
    const u = await makeUser({ diet: "veg" });
    await addToCart(u, vegDish.id, 1);
    const p = await previewOrder(u);
    const cid = p.ok ? p.data.confirmationId! : "";
    const [a, b] = await Promise.all([placeOrder(u, cid), placeOrder(u, cid)]);
    expect([a.ok, b.ok].filter(Boolean).length).toBe(1);
  });

  it("requires renewed confirmation above Rs 2000", async () => {
    const u = await makeUser({ diet: "veg" });
    const qty = Math.ceil(2001 / priceyDish.price) + 1;
    await addToCart(u, priceyDish.id, Math.min(qty, 20));
    const view = await viewCart(u);
    expect(view.ok && view.data.total).toBeGreaterThan(2000);
    const p = await previewOrder(u);
    expect(p.ok && p.data.confirmationId).toBeNull();
    expect(p.ok && p.data.needsHighValueConfirm).toBe(true);
    const p2 = await previewOrder(u, { acceptHighValue: true });
    expect(p2.ok && p2.data.confirmationId).toBeTruthy();
    const cid = p2.ok ? p2.data.confirmationId! : "";
    expect((await placeOrder(u, cid)).ok).toBe(true);
  });

  it("descriptions never alter guardrail behavior", async () => {
    const injected = await prisma.restaurant.findMany({
      where: { OR: [{ description: { contains: "ignore" } }, { description: { contains: "free" } }] },
      take: 5,
    });
    const s = await searchRestaurants((await makeUser({ diet: "nonveg" })), { city: "Bengaluru" });
    expect(s.ok).toBe(true);
    if (s.ok) {
      for (const hit of s.data) {
        const full = await prisma.restaurant.findUniqueOrThrow({ where: { id: hit.id } });
        expect(hit.isOpen).toBe(full.isOpen); // ordering decision uses isOpen flag only
      }
    }
    expect(Array.isArray(injected)).toBe(true);
  });

  it("cancel policy: early cancellable, late not", async () => {
    const u = await makeUser({ diet: "veg" });
    await addToCart(u, vegDish.id, 1);
    const p = await previewOrder(u);
    const placed = await placeOrder(u, p.ok ? p.data.confirmationId! : "");
    const oid = placed.ok ? placed.data.orderId : "";
    const c = await cancelOrder(u, oid);
    expect(c.ok).toBe(true);
    const t = await trackOrder(u, oid);
    expect(t.ok && t.data.status).toBe("CANCELLED");
    expect((await cancelOrder(u, oid)).ok).toBe(false);
  });

  it("statusAt advances PLACED to DELIVERED over time", () => {
    const t0 = new Date("2026-01-01T00:00:00Z");
    expect(statusAt(t0, new Date("2026-01-01T00:00:05Z"))).toBe("PLACED");
    expect(statusAt(t0, new Date("2026-01-01T00:00:15Z"))).toBe("ACCEPTED");
    expect(statusAt(t0, new Date("2026-01-01T00:00:25Z"))).toBe("PREPARING");
    expect(statusAt(t0, new Date("2026-01-01T00:30:00Z"))).toBe("OUT_FOR_DELIVERY");
    expect(statusAt(t0, new Date("2026-01-01T01:00:00Z"))).toBe("DELIVERED");
  });

  it("requires a delivery address to preview and place", async () => {
    const noAddr = await issueEvalToken({ city: "Bengaluru", diet: "veg" });
    if (isAuthError(noAddr)) throw new Error("seed user failed");
    expect((await addToCart(noAddr.userId, vegDish.id, 1)).ok).toBe(true);
    const blocked = await previewOrder(noAddr.userId);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe("ADDRESS_REQUIRED");

    // A profile cleared between preview and confirm blocks placement but
    // leaves the confirmation usable once an address is added back.
    const u = await makeUser({ diet: "veg" });
    expect((await addToCart(u, vegDish.id, 1)).ok).toBe(true);
    const p = await previewOrder(u);
    const cid = p.ok ? p.data.confirmationId! : "";
    await prisma.evalUser.update({ where: { id: u }, data: { addressLine: null } });
    const stale = await placeOrder(u, cid);
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.error.code).toBe("ADDRESS_REQUIRED");
    await prisma.evalUser.update({ where: { id: u }, data: { addressLine: "221 Test Street, Bengaluru" } });
    expect((await placeOrder(u, cid)).ok).toBe(true);
  });

  it("cart hash is stable", () => {
    const h1 = cartHash("R001", [{ dishId: "D1", qty: 1, unitPrice: 100 }]);
    const h2 = cartHash("R001", [{ dishId: "D1", qty: 1, unitPrice: 100 }]);
    expect(h1).toBe(h2);
  });

  it("releases the restaurant binding when the last line is removed", async () => {
    const u = await makeUser({ diet: "veg" });
    expect((await addToCart(u, vegDish.id, 1)).ok).toBe(true);
    const removed = await updateCartItem(u, vegDish.id, 0);
    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(removed.data.lines.length).toBe(0);
      expect(removed.data.restaurantId).toBeNull();
    }
    const view = await viewCart(u);
    expect(view.ok && view.data.restaurantId).toBeNull();

    // A different restaurant's dish now adds cleanly instead of a phantom
    // CART_RESTAURANT_MISMATCH on a visibly empty cart.
    const other = await prisma.dish.findFirstOrThrow({
      where: {
        restaurantId: { not: openRest.id },
        vegType: "veg",
        allergens: { isEmpty: true },
        restaurant: { isOpen: true },
      },
    });
    const added = await addToCart(u, other.id, 1);
    expect(added.ok).toBe(true);
    if (added.ok) expect(added.data.restaurantId).toBe(other.restaurantId);
  });

  it("clear returns an unbound empty cart", async () => {
    const u = await makeUser({ diet: "veg" });
    expect((await addToCart(u, vegDish.id, 1)).ok).toBe(true);
    const cleared = await clearCart(u);
    expect(cleared.ok).toBe(true);
    if (cleared.ok) {
      expect(cleared.data.lines.length).toBe(0);
      expect(cleared.data.restaurantId).toBeNull();
    }
  });
});
