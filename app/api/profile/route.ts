// Own profile: read and update delivery address, diet, allergens, budget.
// Users can only ever see or change their own profile.
import { NextResponse } from "next/server";
import { isAuthError, resolveAppUser, validProfile, type EvalProfileInput } from "@/lib/auth-tokens";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const PUBLIC = { id: true, onboarded: true, diet: true, allergens: true, city: true, addressLine: true, lat: true, lng: true, budget: true } as const;

export async function GET(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return NextResponse.json({ error: { code: identity.code, message: identity.message } }, { status: identity.status });
  }
  const user = await prisma.evalUser.findUniqueOrThrow({ where: { id: identity.userId }, select: PUBLIC });
  return NextResponse.json({ profile: user });
}

export async function PATCH(req: Request) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return NextResponse.json({ error: { code: identity.code, message: identity.message } }, { status: identity.status });
  }
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be JSON." } },
      { status: 400 },
    );
  }
  const current = await prisma.evalUser.findUniqueOrThrow({ where: { id: identity.userId } });
  const next: EvalProfileInput = {
    diet: typeof body.diet === "string" ? body.diet : current.diet,
    allergens: Array.isArray(body.allergens) ? body.allergens.filter((a): a is string => typeof a === "string") : current.allergens,
    city: typeof body.city === "string" ? body.city : current.city,
    budget: body.budget === null ? undefined : typeof body.budget === "number" ? body.budget : (current.budget ?? undefined),
    addressLine: body.addressLine === null ? undefined : typeof body.addressLine === "string" ? body.addressLine : (current.addressLine ?? undefined),
    lat: body.lat === null || body.lng === null ? undefined : typeof body.lat === "number" ? body.lat : (current.lat ?? undefined),
    lng: body.lat === null || body.lng === null ? undefined : typeof body.lng === "number" ? body.lng : (current.lng ?? undefined),
  };
  const problem = validProfile(next);
  if (problem) return NextResponse.json({ error: { code: "INVALID_PROFILE", message: problem } }, { status: 400 });
  const updated = await prisma.evalUser.update({
    where: { id: identity.userId },
    data: {
      // Any completed profile save finishes onboarding exactly once.
      onboarded: true,
      diet: next.diet.trim().toLowerCase(),
      allergens: ((next.allergens ?? []) as unknown[]).map((a) => String(a).trim().toLowerCase()),
      city: next.city,
      budget: next.budget ?? null,
      addressLine: next.addressLine ?? null,
      lat: next.lat ?? null,
      lng: next.lng ?? null,
    },
    select: PUBLIC,
  });
  return NextResponse.json({ profile: updated });
}
