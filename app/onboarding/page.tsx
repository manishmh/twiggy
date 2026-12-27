import { redirect } from "next/navigation";
import OnboardingForm from "@/components/onboarding-form";
import { prisma } from "@/lib/db";
import { getServerAccount } from "@/lib/server-session";

// Protected one-time route: signed-out users go to login, unverified
// accounts verify first, finished profiles go to the app.
export default async function OnboardingPage() {
  const account = await getServerAccount();
  if (!account) redirect("/login?from=/onboarding");
  if (!account.emailVerified) redirect("/verify-email");
  if (account.onboarded) redirect("/chat");
  const profile = await prisma.evalUser.findUniqueOrThrow({
    where: { id: account.userId },
    select: { city: true, diet: true, allergens: true, budget: true, addressLine: true },
  });
  return (
    <OnboardingForm
      signedIn
      initial={{
        city: profile.city,
        diet: profile.diet,
        allergens: profile.allergens,
        budget: profile.budget,
        addressLine: profile.addressLine,
      }}
    />
  );
}
