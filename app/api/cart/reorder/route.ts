import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { reorderFromOrder } from "@/lib/commerce";

export const runtime = "nodejs";

// Refill the cart from a past order. Every line is rechecked against
// current availability and the current profile; blocked dishes are
// reported in `skipped`, never added.
export async function POST(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return NextResponse.json(
      { error: { code: identity.code, message: identity.message } },
      { status: identity.status },
    );
  }
  const body = (await req.json().catch(() => null)) as { orderId?: unknown } | null;
  if (!body || typeof body.orderId !== "string") {
    return NextResponse.json(
      { error: { code: "INVALID_INPUT", message: "orderId (string) is required." } },
      { status: 400 },
    );
  }
  const r = await reorderFromOrder(identity.userId, body.orderId);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error.status });
  return NextResponse.json({ cart: r.data.cart, added: r.data.added, skipped: r.data.skipped });
}
