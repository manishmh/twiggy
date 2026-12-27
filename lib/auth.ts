// Better Auth instance (email/password + Prisma on Neon).
// better-auth owns auth mechanics (User/Session/Account tables); EvalUser
// remains the single commerce identity, linked via managedSub =
// better-auth user id and auto-provisioned on signup.
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./db";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  // Same-origin app + local dev loopback variants (127.0.0.1 vs localhost,
  // and the alternate local ports used for verification).
  trustedOrigins: [
    process.env.BETTER_AUTH_URL,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3002",
    "http://127.0.0.1:3002",
  ].filter((u): u is string => typeof u === "string" && u.length > 0),
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh daily
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // Provision the commerce identity exactly once per account.
          await prisma.evalUser.upsert({
            where: { managedSub: user.id },
            update: {},
            create: { managedSub: user.id, diet: "veg", allergens: [], city: "Bengaluru" },
          });
        },
      },
    },
  },
});

/** Resolve the Better Auth cookie session to the commerce (EvalUser) id. */
export async function commerceUserForSession(
  headers: Headers,
): Promise<{ userId: string } | { error: string }> {
  const session = await auth.api.getSession({ headers });
  if (!session?.user) return { error: "NO_SESSION" };
  const link = await prisma.evalUser.findUnique({
    where: { managedSub: session.user.id },
    select: { id: true },
  });
  if (!link) return { error: "NEEDS_PROFILE" };
  return { userId: link.id };
}
