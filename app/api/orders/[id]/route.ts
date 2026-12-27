import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { trackOrder } from "@/lib/commerce";

export const runtime = "nodejs";

// Current status snapshot for one owned order (same lazy lifecycle as the
// live stream). For continuous updates use ./events.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return NextResponse.json(
      { error: { code: identity.code, message: identity.message } },
      { status: identity.status },
    );
  }
  const { id } = await params;
  const r = await trackOrder(identity.userId, id);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error.status });
  return NextResponse.json({ order: r.data });
}
