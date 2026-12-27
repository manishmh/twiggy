import OnboardingForm from "@/components/onboarding-form";
import { prisma } from "@/lib/db";
import { getServerAccount } from "@/lib/server-session";

// TEMP-REVIEW: gates relaxed so the wizard UI can be reviewed and iterated
// without signing in. Signed-in profiles prefill; everyone else gets blanks
// and is asked to sign in on save. Restore before shipping:
//   if (!account) redirect("/login?from=/onboarding");
//   if (account.onboarded) redirect("/chat");
export default async function OnboardingPage() {
  const account = await getServerAccount();
  if (account) {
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
  return (
    <OnboardingForm
      signedIn={false}
      initial={{ city: "", diet: "", allergens: [], budget: null, addressLine: null }}
    />
  );
}
