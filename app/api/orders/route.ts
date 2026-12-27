import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { listOrders, placeOrder } from "@/lib/commerce";

export const runtime = "nodejs";

function denied(identity: { status: number; code: string; message: string }) {
  return NextResponse.json({ error: { code: identity.code, message: identity.message } }, { status: identity.status });
}

// Newest-first order history for the owning user.
export async function GET(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) return denied(identity);
  const r = await listOrders(identity.userId);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error.status });
  return NextResponse.json({ orders: r.data });
}

// Place the order for a valid, unexpired, single-use preview confirmation.
// The confirmation ID must come from a preview the user was shown —
// browsing, adding, or previewing never places an order by itself.
export async function POST(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) return denied(identity);
  const body = (await req.json().catch(() => null)) as { confirmationId?: unknown } | null;
  if (!body || typeof body.confirmationId !== "string") {
    return NextResponse.json(
      { error: { code: "INVALID_CONFIRMATION", message: "A preview confirmationId (string) is required." } },
      { status: 400 },
    );
  }
  const r = await placeOrder(identity.userId, body.confirmationId);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error.status });
  return NextResponse.json({ order: r.data });
}
