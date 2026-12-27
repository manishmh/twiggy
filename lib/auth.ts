// Better Auth instance (email/password + Prisma on Neon).
// better-auth owns auth mechanics (User/Session/Account tables); EvalUser
// remains the single commerce identity, linked via managedSub =
// better-auth user id and auto-provisioned on signup.
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import nodemailer from "nodemailer";
import { prisma } from "./db";

/**
 * Password-reset delivery. Production sends via SMTP_URL/EMAIL_FROM; without
 * them, development logs the link to the server console and production
 * refuses loudly instead of pretending an email went out.
 */
export async function sendResetPasswordEmail({ user, url }: { user: { email: string }; url: string }) {
  const smtpUrl = process.env.SMTP_URL;
  const from = process.env.EMAIL_FROM;
  if (smtpUrl && from) {
    const transporter = nodemailer.createTransport(smtpUrl);
    await transporter.sendMail({
      from,
      to: user.email,
      subject: "Reset your Twiggy password",
      text: `You asked to reset your Twiggy password. Open this link within one hour to choose a new one:\n\n${url}\n\nIf you didn't ask for this, just ignore this email.`,
      html: `<p>You asked to reset your Twiggy password. Open this link within one hour to choose a new one:</p><p><a href="${url}">${url}</a></p><p>If you didn't ask for this, just ignore this email.</p>`,
    });
    return;
  }
  if (process.env.NODE_ENV !== "production") {
    console.log(`[auth] password reset link for ${user.email}: ${url}`);
    return;
  }
  throw new Error("Password reset email is not configured (set SMTP_URL and EMAIL_FROM).");
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 3600, // single-use link, one hour
    sendResetPassword: ({ user, url }) => sendResetPasswordEmail({ user, url }),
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
          // onboarded stays false until the first /onboarding (or profile) save.
          await prisma.evalUser.upsert({
            where: { managedSub: user.id },
            update: {},
            create: { managedSub: user.id, onboarded: false, diet: "veg", allergens: [], city: "Bengaluru" },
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
