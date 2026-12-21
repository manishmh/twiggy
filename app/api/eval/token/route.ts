import { NextResponse } from "next/server";
import { isAuthError, issueEvalToken, type EvalProfileInput } from "@/lib/auth-tokens";

export const runtime = "nodejs";

// Challenge contract: accepts a profile, creates a fresh isolated user,
// returns {"token": "..."}. The token is a bearer credential for /mcp.
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be JSON." } },
      { status: 400 },
    );
  }
  const result = await issueEvalToken((body ?? {}) as EvalProfileInput);
  if (isAuthError(result)) {
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status: result.status },
    );
  }
  return NextResponse.json({ token: result.token });
}
