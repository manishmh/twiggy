// Genie chat endpoint. Authenticated; never exposes provider keys.
// - {messages:[...]} runs one agent turn (JSON, or SSE stream with stream:true).
// - {confirmationId} places the order server-side for a displayed preview.
// The model has no place_order tool: only an explicit confirmationId places.
import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { handleGenieTurn } from "@/lib/genie";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return NextResponse.json(
      { error: { code: identity.code, message: identity.message } },
      { status: identity.status },
    );
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be JSON." } },
      { status: 400 },
    );
  }
  return handleGenieTurn({ userId: identity.userId, body: (body ?? {}) as never });
}
