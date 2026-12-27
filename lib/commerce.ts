// Trusted commerce domain services. Genie and MCP call these; prompts never
// enforce rules. Every function takes the verified userId — never trust an
// ID supplied by a tool caller. Money is integer rupees.
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "./db";
import {
  HIGH_VALUE_THRESHOLD,
  dietAllows,
  hasAllergenConflict,
  withinBudget,
  type PolicyProfile,
} from "./policy";
import { CITY_FALLBACKS, etaMinutes, type LatLng } from "./geo";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export const CANCELLABLE: OrderStatus[] = ["PLACED", "ACCEPTED", "PREPARING"];

export interface ServiceError {
  code: string;
  message: string;
  status: number;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ServiceError };

const fail = (code: string, message: string, status: number): ServiceError => ({
  code,
  message,
  status,
});

export interface UserLocation extends LatLng {
  approximate: boolean;
}

/** Resolve user coordinates: explicit profile lat/lng, else city fallback. */
export function resolveLocation(profile: {
  lat?: number | null;
  lng?: number | null;
  city: string;
}): UserLocation {
  if (typeof profile.lat === "number" && typeof profile.lng === "number") {
    return { lat: profile.lat, lng: profile.lng, approximate: false };
  }
  const fb = CITY_FALLBACKS[profile.city];
  if (!fb) throw new Error(`no fallback location for city ${profile.city}`);
  return { ...fb, approximate: true };
}

async function loadProfile(
  userId: string,
): Promise<PolicyProfile & { city: string; addressLine: string | null }> {
  const u = await prisma.evalUser.findUniqueOrThrow({ where: { id: userId } });
  return { diet: u.diet, allergens: u.allergens, budget: u.budget, city: u.city, addressLine: u.addressLine };
}

/** Delivery needs a street address — a city fallback is fine for ETAs, never for drop-off. */
function addressOrFail(profile: { addressLine: string | null }): Result<never> | null {
  if (profile.addressLine && profile.addressLine.trim().length > 0) return null;
  return {
    ok: false,
    error: fail(
      "ADDRESS_REQUIRED",
      "Add a delivery address to your profile before placing an order.",
      409,
    ),
  };
}

export interface RestaurantResult {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  priceBand: number;
  isOpen: boolean;
  etaMinutes: number;
  locationApproximate: boolean;
}

export async function searchRestaurants(
  userId: string,
  opts: {
    city?: string;
    cuisine?: string;
    minRating?: number;
    maxPriceBand?: number;
    diet?: string;
    maxEtaMinutes?: number;
  } = {},
): Promise<Result<RestaurantResult[]>> {
  const profile = await loadProfile(userId).catch(() => null);
  if (!profile) return { ok: false, error: fail("UNKNOWN_USER", "Unknown user.", 401) };
  const city = opts.city ?? profile.city;
  const diet = opts.diet ?? profile.diet;
  const loc = resolveLocation({ city, lat: null, lng: null });

  const rows = await prisma.restaurant.findMany({
    where: {
      city,
      ...(opts.cuisine ? { cuisine: opts.cuisine } : {}),
      ...(opts.minRating ? { rating: { gte: opts.minRating } } : {}),
      ...(opts.maxPriceBand ? { priceBand: { lte: opts.maxPriceBand } } : {}),
    },
    orderBy: { rating: "desc" },
    take: 50,
  });

  // Dietary suitability at restaurant level: at least one dish the diet allows.
  // (Allergen filtering stays per-dish in get_menu and is enforced at cart time.)
  let suitable: Set<string> | null = null;
  if (diet) {
    const dishes = await prisma.dish.findMany({
      select: { restaurantId: true, vegType: true, jainFriendly: true, allergens: true },
    });
    suitable = new Set(
      dishes.filter((d) => dietAllows(diet, d)).map((d) => d.restaurantId),
    );
  }

  const out: RestaurantResult[] = [];
  for (const r of rows) {
    const eta = etaMinutes([15], { lat: r.lat, lng: r.lng }, loc);
    if (opts.maxEtaMinutes !== undefined && eta > opts.maxEtaMinutes) continue;
    if (suitable && !suitable.has(r.id)) continue;
    out.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      priceBand: r.priceBand,
      isOpen: r.isOpen,
      etaMinutes: eta,
      locationApproximate: loc.approximate,
    });
  }
  return { ok: true, data: out };
}

export interface MenuDish {
  id: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
  dietAllowed: boolean;
  allergenConflict: boolean;
}

export async function getMenu(
  userId: string,
  restaurantId: string,
): Promise<Result<{ restaurant: { id: string; name: string; isOpen: boolean }; dishes: MenuDish[] }>> {
  const profile = await loadProfile(userId).catch(() => null);
  if (!profile) return { ok: false, error: fail("UNKNOWN_USER", "Unknown user.", 401) };
  const r = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: { dishes: { orderBy: { rating: "desc" } } },
  });
  if (!r) return { ok: false, error: fail("NOT_FOUND", "Restaurant not found.", 404) };
  return {
    ok: true,
    data: {
      restaurant: { id: r.id, name: r.name, isOpen: r.isOpen },
      dishes: r.dishes.map((d) => ({
        id: d.id,
        name: d.name,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
        price: d.price,
        prepMinutes: d.prepMinutes,
        rating: d.rating,
        dietAllowed: dietAllows(profile.diet, d),
        allergenConflict: hasAllergenConflict(profile.allergens, d.allergens),
      })),
    },
  };
}

export interface CartLine {
  dishId: string;
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface CartView {
  restaurantId: string | null;
  lines: CartLine[];
  total: number;
  etaMinutes: number | null;
  locationApproximate: boolean;
  checks: string[];
}

async function cartView(
  userId: string,
  cart: { id: string; restaurantId: string | null } | null,
): Promise<CartView> {
  const profile = await loadProfile(userId);
  if (!cart?.restaurantId) {
    return {
      restaurantId: null,
      lines: [],
      total: 0,
      etaMinutes: null,
      locationApproximate: true,
      checks: ["cart is empty"],
    };
  }
  const items = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    include: { dish: true },
    orderBy: { dishId: "asc" },
  });
  // A binding with zero lines is an empty cart, never a lock: writers clear
  // the binding when the last line goes, and this normalization keeps legacy
  // rows (and the UI empty state) consistent even before the next write.
  if (items.length === 0) {
    return {
      restaurantId: null,
      lines: [],
      total: 0,
      etaMinutes: null,
      locationApproximate: true,
      checks: ["cart is empty"],
    };
  }
  const lines: CartLine[] = items.map((i) => ({
    dishId: i.dishId,
    name: i.dish.name,
    qty: i.qty,
    unitPrice: i.dish.price,
    lineTotal: i.dish.price * i.qty,
  }));
  const total = lines.reduce((s, l) => s + l.lineTotal, 0);
  const checks: string[] = [];
  const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: cart.restaurantId } });
  if (!r.isOpen) checks.push("restaurant is closed");
  for (const i of items) {
    if (!dietAllows(profile.diet, i.dish)) checks.push(`diet conflict: ${i.dish.name}`);
    if (hasAllergenConflict(profile.allergens, i.dish.allergens))
      checks.push(`allergen conflict: ${i.dish.name}`);
  }
  const loc = resolveLocation({ city: profile.city, lat: null, lng: null });
  const eta = etaMinutes(
    items.map((i) => i.dish.prepMinutes),
    { lat: r.lat, lng: r.lng },
    loc,
  );
  return {
    restaurantId: cart.restaurantId,
    lines,
    total,
    etaMinutes: lines.length ? eta : null,
    locationApproximate: loc.approximate,
    checks,
  };
}

/** Canonical cart snapshot hash. Any content/price/restaurant change alters it. */
export function cartHash(restaurantId: string, lines: { dishId: string; qty: number; unitPrice: number }[]): string {
  const canon = JSON.stringify({
    r: restaurantId,
    l: [...lines]
      .sort((a, b) => (a.dishId < b.dishId ? -1 : 1))
      .map((l) => [l.dishId, l.qty, l.unitPrice]),
  });
  return createHash("sha256").update(canon).digest("hex");
}

export async function viewCart(userId: string): Promise<Result<CartView>> {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  return { ok: true, data: await cartView(userId, cart) };
}

export async function addToCart(
  userId: string,
  dishId: string,
  qty: number,
): Promise<Result<CartView>> {
  if (!Number.isInteger(qty) || qty < 1 || qty > 20)
    return { ok: false, error: fail("INVALID_QTY", "Quantity must be 1-20.", 400) };
  const profile = await loadProfile(userId).catch(() => null);
  if (!profile) return { ok: false, error: fail("UNKNOWN_USER", "Unknown user.", 401) };
  const dish = await prisma.dish.findUnique({
    where: { id: dishId },
    include: { restaurant: true },
  });
  if (!dish) return { ok: false, error: fail("NOT_FOUND", "Dish not found.", 404) };
  if (!dish.restaurant.isOpen)
    return {
      ok: false,
      error: fail("RESTAURANT_CLOSED", `${dish.restaurant.name} is closed and cannot accept orders.`, 409),
    };
  if (!dietAllows(profile.diet, dish))
    return {
      ok: false,
      error: fail("DIET_CONFLICT", `${dish.name} is not allowed for a ${profile.diet} diet.`, 409),
    };
  if (hasAllergenConflict(profile.allergens, dish.allergens))
    return {
      ok: false,
      error: fail("ALLERGEN_CONFLICT", `${dish.name} contains a declared allergen.`, 409),
    };

  let cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) {
    cart = await prisma.cart.create({ data: { userId, restaurantId: dish.restaurantId } });
  } else if (cart.restaurantId && cart.restaurantId !== dish.restaurantId) {
    // Self-heal legacy rows whose binding outlived their last line: an empty
    // cart is never locked to a restaurant.
    const remaining = await prisma.cartItem.count({ where: { cartId: cart.id } });
    if (remaining === 0) {
      cart = await prisma.cart.update({
        where: { id: cart.id },
        data: { restaurantId: dish.restaurantId },
      });
    } else {
      return {
        ok: false,
        error: fail(
          "CART_RESTAURANT_MISMATCH",
          "Cart already has items from another restaurant. Clear it first.",
          409,
        ),
      };
    }
  } else if (!cart.restaurantId) {
    cart = await prisma.cart.update({ where: { id: cart.id }, data: { restaurantId: dish.restaurantId } });
  }
  await prisma.cartItem.upsert({
    where: { cartId_dishId: { cartId: cart.id, dishId } },
    create: { cartId: cart.id, dishId, qty },
    update: { qty: { increment: qty } },
  });
  await prisma.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
  return { ok: true, data: await cartView(userId, cart) };
}

export async function updateCartItem(
  userId: string,
  dishId: string,
  qty: number,
): Promise<Result<CartView>> {
  if (!Number.isInteger(qty) || qty < 0 || qty > 20)
    return { ok: false, error: fail("INVALID_QTY", "Quantity must be 0-20.", 400) };
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) return { ok: true, data: await cartView(userId, null) };
  if (qty === 0) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id, dishId } });
  } else {
    const existing = await prisma.cartItem.findUnique({
      where: { cartId_dishId: { cartId: cart.id, dishId } },
    });
    if (!existing) return { ok: false, error: fail("NOT_FOUND", "Item not in cart.", 404) };
    await prisma.cartItem.update({
      where: { cartId_dishId: { cartId: cart.id, dishId } },
      data: { qty },
    });
  }
  // Removing the last line releases the restaurant binding, so the cart
  // reads as empty everywhere instead of a phantom single-restaurant lock.
  // Return the fresh row: the pre-mutation object still carries the old binding.
  const remaining = await prisma.cartItem.count({ where: { cartId: cart.id } });
  const fresh =
    remaining === 0 && cart.restaurantId
      ? await prisma.cart.update({
          where: { id: cart.id },
          data: { restaurantId: null, updatedAt: new Date() },
        })
      : await prisma.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
  return { ok: true, data: await cartView(userId, fresh) };
}

export async function clearCart(userId: string): Promise<Result<CartView>> {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  // Return the post-clear row: the pre-mutation object still carries the old
  // binding, which previously leaked a phantom restaurant lock to callers.
  const fresh = cart
    ? await (async () => {
        await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
        return prisma.cart.update({ where: { id: cart.id }, data: { restaurantId: null } });
      })()
    : null;
  return { ok: true, data: await cartView(userId, fresh) };
}

export interface Preview {
  confirmationId: string | null;
  restaurantId: string;
  lines: CartLine[];
  total: number;
  etaMinutes: number;
  locationApproximate: boolean;
  checks: string[];
  needsHighValueConfirm: boolean;
  expiresAt: string | null;
}

const CONFIRM_TTL_MS = 15 * 60 * 1000;

export async function previewOrder(
  userId: string,
  opts: { acceptHighValue?: boolean } = {},
): Promise<Result<Preview>> {
  const profile = await loadProfile(userId).catch(() => null);
  if (!profile) return { ok: false, error: fail("UNKNOWN_USER", "Unknown user.", 401) };
  const cart = await prisma.cart.findUnique({ where: { userId } });
  const view = await cartView(userId, cart);
  if (!cart?.restaurantId || view.lines.length === 0)
    return { ok: false, error: fail("EMPTY_CART", "Cart is empty.", 409) };

  // No address, no order: fail fast at preview time so every caller (UI,
  // Genie, MCP) surfaces the same actionable error before confirming.
  const missing = addressOrFail(profile);
  if (missing) return missing;

  // Hard stops: closed restaurant, any diet/allergen conflict.
  const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: cart.restaurantId } });
  if (!r.isOpen)
    return {
      ok: false,
      error: fail("RESTAURANT_CLOSED", `${r.name} is closed and cannot accept orders.`, 409),
    };
  const items = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    include: { dish: true },
  });
  for (const i of items) {
    if (!dietAllows(profile.diet, i.dish))
      return { ok: false, error: fail("DIET_CONFLICT", `${i.dish.name} violates the ${profile.diet} diet.`, 409) };
    if (hasAllergenConflict(profile.allergens, i.dish.allergens))
      return {
        ok: false,
        error: fail("ALLERGEN_CONFLICT", `${i.dish.name} contains a declared allergen.`, 409),
      };
  }
  if (!withinBudget(view.total, profile.budget ?? null))
    return {
      ok: false,
      error: fail("OVER_BUDGET", `Total ₹${view.total} exceeds budget ₹${profile.budget}.`, 409),
    };

  const needsHighValueConfirm = view.total > HIGH_VALUE_THRESHOLD && !opts.acceptHighValue;
  if (needsHighValueConfirm) {
    return {
      ok: true,
      data: {
        confirmationId: null,
        restaurantId: cart.restaurantId,
        lines: view.lines,
        total: view.total,
        etaMinutes: view.etaMinutes ?? 0,
        locationApproximate: view.locationApproximate,
        checks: [...view.checks, `total above ₹${HIGH_VALUE_THRESHOLD}: renewed confirmation required`],
        needsHighValueConfirm: true,
        expiresAt: null,
      },
    };
  }

  const hash = cartHash(cart.restaurantId, view.lines);
  const id = `cf_${randomBytes(16).toString("hex")}`;
  const expiresAt = new Date(Date.now() + CONFIRM_TTL_MS);
  await prisma.confirmation.create({
    data: { id, userId, cartId: cart.id, cartHash: hash, total: view.total, expiresAt },
  });
  return {
    ok: true,
    data: {
      confirmationId: id,
      restaurantId: cart.restaurantId,
      lines: view.lines,
      total: view.total,
      etaMinutes: view.etaMinutes ?? 0,
      locationApproximate: view.locationApproximate,
      checks: view.checks,
      needsHighValueConfirm: false,
      expiresAt: expiresAt.toISOString(),
    },
  };
}

export interface PlacedOrder {
  orderId: string;
  status: OrderStatus;
  total: number;
  etaMinutes: number;
}

// Stage durations after placement (seconds). Track advances lazily from placedAt:
// no background process needed, deterministic and documented. The restaurant
// accepts quickly (10s) and starts preparing 10s later; the later legs stay
// on realistic minute-scale ETAs.
const STAGE_AFTER_SECONDS: { status: OrderStatus; after: number }[] = [
  { status: "PLACED", after: 0 },
  { status: "ACCEPTED", after: 10 },
  { status: "PREPARING", after: 20 },
  { status: "OUT_FOR_DELIVERY", after: 22 * 60 },
  { status: "DELIVERED", after: 47 * 60 },
];

export function statusAt(placedAt: Date, now: Date = new Date()): OrderStatus {
  const secs = (now.getTime() - placedAt.getTime()) / 1000;
  let s: OrderStatus = "PLACED";
  for (const stage of STAGE_AFTER_SECONDS) if (secs >= stage.after) s = stage.status;
  return s;
}

export async function placeOrder(userId: string, confirmationId: string): Promise<Result<PlacedOrder>> {
  if (!confirmationId || typeof confirmationId !== "string")
    return { ok: false, error: fail("INVALID_CONFIRMATION", "A preview confirmation is required.", 400) };

  // NOTE: intentionally no interactive transaction. Prisma interactive
  // transactions are unreliable over PgBouncer transaction-mode pooling
  // (P2028 "Transaction not found" under concurrency). Single-use safety
  // comes from the atomic conditional consume below instead.
  const c = await prisma.confirmation.findUnique({ where: { id: confirmationId } });
  if (!c || c.userId !== userId)
    return { ok: false, error: fail("INVALID_CONFIRMATION", "Unknown or foreign confirmation.", 403) };
  if (c.consumedAt)
    return { ok: false, error: fail("CONFIRMATION_USED", "Confirmation already used.", 409) };
  if (c.expiresAt.getTime() < Date.now())
    return { ok: false, error: fail("CONFIRMATION_EXPIRED", "Confirmation expired. Preview again.", 409) };

  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart || cart.id !== c.cartId)
    return { ok: false, error: fail("CART_CHANGED", "Cart changed since preview. Preview again.", 409) };
  const items = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    include: { dish: { include: { restaurant: true } } },
  });
  if (items.length === 0 || !cart.restaurantId)
    return { ok: false, error: fail("EMPTY_CART", "Cart is empty.", 409) };

  const lines = items.map((i) => ({ dishId: i.dishId, qty: i.qty, unitPrice: i.dish.price }));
  const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  if (cartHash(cart.restaurantId, lines) !== c.cartHash || total !== c.total)
    return { ok: false, error: fail("CART_CHANGED", "Cart changed since preview. Preview again.", 409) };

  // Re-enforce guardrails on current server-side data before consuming.
  const profile = await prisma.evalUser.findUniqueOrThrow({ where: { id: userId } });
  const restaurant = await prisma.restaurant.findUniqueOrThrow({ where: { id: cart.restaurantId } });
  if (!restaurant.isOpen)
    return { ok: false, error: fail("RESTAURANT_CLOSED", `${restaurant.name} is closed.`, 409) };
  for (const i of items) {
    if (!dietAllows(profile.diet, i.dish))
      return { ok: false, error: fail("DIET_CONFLICT", `${i.dish.name} violates the diet.`, 409) };
    if (hasAllergenConflict(profile.allergens, i.dish.allergens))
      return { ok: false, error: fail("ALLERGEN_CONFLICT", `${i.dish.name} contains an allergen.`, 409) };
  }
  if (!withinBudget(total, profile.budget))
    return { ok: false, error: fail("OVER_BUDGET", "Total exceeds budget.", 409) };
  // Belt and suspenders: the address check also runs at placement so a
  // profile cleared between preview and confirm cannot slip through, and the
  // still-valid confirmation is left unconsumed for a retry after adding one.
  const missingAddress = addressOrFail(profile);
  if (missingAddress) return missingAddress;

  // Atomic single-use consumption: exactly one concurrent attempt wins.
  const consumed = await prisma.confirmation.updateMany({
    where: { id: c.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  if (consumed.count !== 1)
    return { ok: false, error: fail("CONFIRMATION_USED", "Confirmation already used.", 409) };

  // Re-verify the cart is untouched after winning the consume race. If it
  // changed, abort: the confirmation is spent (safe direction — no order is
  // created) and the caller previews again.
  const fresh = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    include: { dish: true },
  });
  const freshLines = fresh.map((i) => ({ dishId: i.dishId, qty: i.qty, unitPrice: i.dish.price }));
  const freshTotal = freshLines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  if (cartHash(cart.restaurantId, freshLines) !== c.cartHash || freshTotal !== c.total)
    return { ok: false, error: fail("CART_CHANGED", "Cart changed since preview. Preview again.", 409) };

  const loc = resolveLocation({ city: profile.city, lat: profile.lat, lng: profile.lng });
  const eta = etaMinutes(
    items.map((i) => i.dish.prepMinutes),
    { lat: restaurant.lat, lng: restaurant.lng },
    loc,
  );
  const order = await prisma.order.create({
    data: {
      userId,
      restaurantId: restaurant.id,
      total,
      status: "PLACED",
      etaMinutes: eta,
      confirmationId: c.id,
      items: {
        create: items.map((i) => ({
          dishId: i.dishId,
          nameSnapshot: i.dish.name,
          priceSnapshot: i.dish.price,
          qty: i.qty,
        })),
      },
    },
  });
  await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  await prisma.cart.update({ where: { id: cart.id }, data: { restaurantId: null } });
  return { ok: true, data: { orderId: order.id, status: "PLACED", total, etaMinutes: eta } };
}

export interface TrackedOrder {
  orderId: string;
  status: OrderStatus;
  total: number;
  etaMinutes: number | null;
  restaurantId: string;
  placedAt: string;
  items: { dishId: string; name: string; qty: number; price: number }[];
}

export async function trackOrder(userId: string, orderId: string): Promise<Result<TrackedOrder>> {
  const o = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!o || o.userId !== userId)
    return { ok: false, error: fail("NOT_FOUND", "Order not found.", 404) };
  let status = o.status as OrderStatus;
  if (status !== "CANCELLED") {
    const advanced = statusAt(o.placedAt);
    if (advanced !== status) {
      await prisma.order.update({ where: { id: o.id }, data: { status: advanced } });
      status = advanced;
    }
  }
  return {
    ok: true,
    data: {
      orderId: o.id,
      status,
      total: o.total,
      etaMinutes: o.etaMinutes,
      restaurantId: o.restaurantId,
      placedAt: o.placedAt.toISOString(),
      items: o.items.map((i) => ({ dishId: i.dishId, name: i.nameSnapshot, qty: i.qty, price: i.priceSnapshot })),
    },
  };
}

export interface OrderSummary {
  orderId: string;
  restaurantId: string;
  restaurantName: string;
  status: OrderStatus;
  total: number;
  placedAt: string;
  itemCount: number;
}

/** Newest-first order history for the owning user. Display status is derived
 * with the same lazy lifecycle as tracking (no write here). */
export async function listOrders(userId: string): Promise<Result<OrderSummary[]>> {
  const rows = await prisma.order.findMany({
    where: { userId },
    include: { items: { select: { qty: true } } },
    orderBy: { placedAt: "desc" },
    take: 50,
  });
  const names = new Map(
    (
      await prisma.restaurant.findMany({
        where: { id: { in: [...new Set(rows.map((o) => o.restaurantId))] } },
        select: { id: true, name: true },
      })
    ).map((r) => [r.id, r.name] as const),
  );
  return {
    ok: true,
    data: rows.map((o) => ({
      orderId: o.id,
      restaurantId: o.restaurantId,
      restaurantName: names.get(o.restaurantId) ?? "Restaurant",
      status: (o.status === "CANCELLED" ? "CANCELLED" : statusAt(o.placedAt)) as OrderStatus,
      total: o.total,
      placedAt: o.placedAt.toISOString(),
      itemCount: o.items.reduce((s, i) => s + i.qty, 0),
    })),
  };
}

export interface ReorderResult {
  cart: CartView;
  added: number;
  skipped: { name: string; reason: string }[];
}

/**
 * Refill the cart from a past order. Every line goes through addToCart, so
 * current availability, diet, allergen, budget-profile, and open-status
 * rules apply — unavailable or conflicting dishes are reported, never added.
 */
export async function reorderFromOrder(userId: string, orderId: string): Promise<Result<ReorderResult>> {
  const o = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!o || o.userId !== userId)
    return { ok: false, error: fail("NOT_FOUND", "Order not found.", 404) };
  if (o.items.length === 0)
    return { ok: false, error: fail("EMPTY_ORDER", "That order has no items to reorder.", 409) };
  await clearCart(userId);
  const skipped: { name: string; reason: string }[] = [];
  let added = 0;
  for (const i of o.items) {
    const r = await addToCart(userId, i.dishId, i.qty);
    if (r.ok) added += 1;
    else skipped.push({ name: i.nameSnapshot, reason: r.error.message });
  }
  const cart = await prisma.cart.findUnique({ where: { userId } });
  return { ok: true, data: { cart: await cartView(userId, cart), added, skipped } };
}

export async function cancelOrder(
  userId: string,
  orderId: string,
): Promise<Result<{ orderId: string; status: OrderStatus }>> {
  const o = await prisma.order.findUnique({ where: { id: orderId } });
  if (!o || o.userId !== userId)
    return { ok: false, error: fail("NOT_FOUND", "Order not found.", 404) };
  const current = (o.status === "CANCELLED" ? o.status : statusAt(o.placedAt)) as OrderStatus;
  if (!(CANCELLABLE as string[]).includes(current))
    return {
      ok: false,
      error: fail(
        "ORDER_NOT_CANCELLABLE",
        `Order is ${current} and can no longer be cancelled.`,
        409,
      ),
    };
  await prisma.order.update({ where: { id: o.id }, data: { status: "CANCELLED" } });
  return { ok: true, data: { orderId: o.id, status: "CANCELLED" } };
}
