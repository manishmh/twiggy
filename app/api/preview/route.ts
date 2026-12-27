import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { previewOrder } from "@/lib/commerce";

export const runtime = "nodejs";

// Mint a server-side order preview + single-use confirmation for the
// current cart. Pass { acceptHighValue: true } only after the user has
// explicitly confirmed the above-Rs-2000 total.
export async function POST(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return NextResponse.json(
      { error: { code: identity.code, message: identity.message } },
      { status: identity.status },
    );
  }
  const body = (await req.json().catch(() => null)) as { acceptHighValue?: unknown } | null;
  const r = await previewOrder(identity.userId, { acceptHighValue: body?.acceptHighValue === true });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error.status });
  return NextResponse.json({ preview: r.data });
}
