import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { cancelOrder } from "@/lib/commerce";

export const runtime = "nodejs";

// Cancel one owned order while the lifecycle still allows it
// (PLACED / ACCEPTED / PREPARING). Terminal states stay terminal.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return NextResponse.json(
      { error: { code: identity.code, message: identity.message } },
      { status: identity.status },
    );
  }
  const { id } = await params;
  const r = await cancelOrder(identity.userId, id);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error.status });
  return NextResponse.json({ order: r.data });
}
