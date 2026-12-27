// Bearer identity for HTTP + MCP.
// Two genuine server-verified methods:
// 1. Eval tokens: opaque random tokens, sha256-hashed at rest, bound to one
//    EvalUser. Issued by POST /api/eval/token (the challenge contract).
// 2. Managed Neon Auth JWTs: verified against NEON_AUTH_JWKS_URL, mapped to
//    an EvalUser through the linked managed subject id.
import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { prisma } from "./db";
import { isValidDiet } from "./policy";

export const SUPPORTED_CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

export interface EvalProfileInput {
  diet: string;
  allergens?: string[];
  city: string;
  budget?: number;
  addressLine?: string;
  lat?: number;
  lng?: number;
}

export interface Identity {
  kind: "eval" | "managed";
  userId: string;
}

export interface AuthError {
  status: number;
  code: string;
  message: string;
}

/** Shared profile validation for eval tokens and account signup. */
export function validProfile(p: EvalProfileInput): string | null {
  if (!isValidDiet(p.diet ?? "")) return "diet must be veg, jain, eggetarian, or nonveg";
  if (p.allergens !== undefined) {
    if (!Array.isArray(p.allergens) || p.allergens.some((a) => typeof a !== "string" || !a.trim()))
      return "allergens must be an array of names";
  }
  if (!SUPPORTED_CITIES.includes(p.city))
    return `city must be one of ${SUPPORTED_CITIES.join(", ")}`;
  if (p.budget !== undefined && !(typeof p.budget === "number" && p.budget > 0))
    return "budget must be a positive number";
  if ((p.lat === undefined) !== (p.lng === undefined)) return "lat and lng must be set together";
  if (p.lat !== undefined && (p.lat < -90 || p.lat > 90 || p.lng! < -180 || p.lng! > 180))
    return "lat/lng out of range";
  return null;
}

export async function issueEvalToken(
  input: EvalProfileInput,
): Promise<{ token: string; userId: string } | AuthError> {
  const problem = validProfile(input);
  if (problem) return { status: 400, code: "INVALID_PROFILE", message: problem };
  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const user = await prisma.evalUser.create({
    data: {
      diet: input.diet.trim().toLowerCase(),
      allergens: (input.allergens ?? []).map((a) => a.trim().toLowerCase()),
      city: input.city,
      budget: input.budget ?? null,
      addressLine: input.addressLine ?? null,
      lat: input.lat ?? null,
      lng: input.lng ?? null,
      tokens: { create: { tokenHash } },
    },
  });
  return { token, userId: user.id };
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

async function verifyManagedJwt(token: string): Promise<Identity | AuthError> {
  const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!jwksUrl || !baseUrl)
    return { status: 503, code: "AUTH_NOT_CONFIGURED", message: "Managed auth is not configured." };
  try {
    jwks ??= createRemoteJWKSet(new URL(jwksUrl));
    const { payload } = await jwtVerify(token, jwks, { issuer: baseUrl });
    const sub = typeof payload.sub === "string" ? payload.sub : null;
    if (!sub) return { status: 401, code: "INVALID_TOKEN", message: "Token has no subject." };
    const user = await prisma.evalUser.findUnique({ where: { managedSub: sub } });
    if (!user)
      return {
        status: 403,
        code: "NEEDS_PROFILE",
        message: "Signed in, but no commerce profile is linked yet.",
      };
    return { kind: "managed", userId: user.id };
  } catch {
    return { status: 401, code: "INVALID_TOKEN", message: "Bearer token is invalid." };
  }
}

export async function resolveBearer(req: Request): Promise<Identity | AuthError> {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer (.+)$/i.exec(header.trim());
  if (!match) return { status: 401, code: "NO_TOKEN", message: "Missing bearer token." };
  const token = match[1].trim();
  if (token.includes(".")) return verifyManagedJwt(token);
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const row = await prisma.evalToken.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true } } },
  });
  if (!row || row.revokedAt) return { status: 401, code: "INVALID_TOKEN", message: "Bearer token is invalid." };
  return { kind: "eval", userId: row.user.id };
}

export function isAuthError(x: object): x is AuthError {
  return "status" in x && typeof (x as AuthError).status === "number";
}

/**
 * Unified app identity: eval/MCP bearer tokens first, then the Better Auth
 * browser session cookie (mapped to the same EvalUser spine). /mcp keeps
 * using resolveBearer (bearer-only); browser-facing routes use this.
 */
export async function resolveAppUser(req: Request): Promise<Identity | AuthError> {
  const header = req.headers.get("authorization") ?? "";
  if (/^Bearer /i.test(header.trim())) return resolveBearer(req);
  try {
    const { commerceUserForSession } = await import("./auth");
    const via = await commerceUserForSession(req.headers);
    if ("error" in via) {
      return via.error === "NEEDS_PROFILE"
        ? { status: 403, code: "NEEDS_PROFILE", message: "Signed in, but no commerce profile is linked yet." }
        : { status: 401, code: "NO_TOKEN", message: "Missing bearer token." };
    }
    return { kind: "managed", userId: via.userId };
  } catch {
    return { status: 401, code: "NO_TOKEN", message: "Missing bearer token." };
  }
}
