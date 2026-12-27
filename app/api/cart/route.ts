import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { viewCart } from "@/lib/commerce";

export const runtime = "nodejs";

// Authenticated cart snapshot for the live-cart panel. Same trusted
// viewCart service the agent tools use — no parallel implementation.
export async function GET(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return NextResponse.json(
      { error: { code: identity.code, message: identity.message } },
      { status: identity.status },
    );
  }
  const r = await viewCart(identity.userId);
  if (!r.ok) {
    return NextResponse.json({ error: r.error }, { status: r.error.status });
  }
  return NextResponse.json({ cart: r.data });
}
