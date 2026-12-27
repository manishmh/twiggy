import { redirect } from "next/navigation";
import SignupForm from "@/components/signup-form";
import { getServerAccount } from "@/lib/server-session";

// Public route with a forward bounce: signed-in accounts never see the form.
export default async function SignupPage() {
  const account = await getServerAccount();
  if (account && !account.emailVerified) redirect("/verify-email");
  if (account) redirect(account.onboarded ? "/chat" : "/onboarding");
  return <SignupForm />;
}
