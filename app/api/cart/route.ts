import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { addToCart, clearCart, updateCartItem, viewCart } from "@/lib/commerce";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

function denied(identity: { status: number; code: string; message: string }) {
  return NextResponse.json({ error: { code: identity.code, message: identity.message } }, { status: identity.status });
}

function failed(error: { code: string; message: string }, status: number) {
  return NextResponse.json({ error }, { status });
}

// Authenticated cart snapshot for the live-cart panel. Same trusted
// viewCart service the agent tools use — no parallel implementation.
// Restaurant display metadata is enriched here for the UI only; the MCP
// tool output schema and commerce service contract stay untouched.
export async function GET(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) return denied(identity);
  const r = await viewCart(identity.userId);
  if (!r.ok) return failed(r.error, r.error.status);
  const [restaurant, profile] = await Promise.all([
    r.data.restaurantId
      ? prisma.restaurant.findUnique({
          where: { id: r.data.restaurantId },
          select: { name: true, cuisine: true },
        })
      : Promise.resolve(null),
    prisma.evalUser.findUnique({
      where: { id: identity.userId },
      select: { budget: true },
    }),
  ]);
  return NextResponse.json({
    cart: {
      ...r.data,
      restaurantName: restaurant?.name ?? null,
      restaurantCuisine: restaurant?.cuisine ?? null,
      budget: profile?.budget ?? null,
    },
  });
}

/** Add a dish: { dishId, qty }. Enforces open/diet/allergen rules. */
export async function POST(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) return denied(identity);
  const body = (await req.json().catch(() => null)) as { dishId?: unknown; qty?: unknown } | null;
  if (!body || typeof body.dishId !== "string" || typeof body.qty !== "number") {
    return failed({ code: "INVALID_INPUT", message: "dishId (string) and qty (number) are required." }, 400);
  }
  const r = await addToCart(identity.userId, body.dishId, body.qty);
  if (!r.ok) return failed(r.error, r.error.status);
  return NextResponse.json({ cart: r.data });
}

/** Change a line quantity: { dishId, qty }. qty 0 removes the line. */
export async function PATCH(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) return denied(identity);
  const body = (await req.json().catch(() => null)) as { dishId?: unknown; qty?: unknown } | null;
  if (!body || typeof body.dishId !== "string" || typeof body.qty !== "number") {
    return failed({ code: "INVALID_INPUT", message: "dishId (string) and qty (number) are required." }, 400);
  }
  const r = await updateCartItem(identity.userId, body.dishId, body.qty);
  if (!r.ok) return failed(r.error, r.error.status);
  return NextResponse.json({ cart: r.data });
}

/** Remove one line ({ dishId }) or clear the whole cart (empty body). */
export async function DELETE(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) return denied(identity);
  const body = (await req.json().catch(() => null)) as { dishId?: unknown } | null;
  const r =
    body && typeof body.dishId === "string"
      ? await updateCartItem(identity.userId, body.dishId, 0)
      : await clearCart(identity.userId);
  if (!r.ok) return failed(r.error, r.error.status);
  return NextResponse.json({ cart: r.data });
}
