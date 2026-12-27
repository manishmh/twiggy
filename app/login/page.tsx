import { redirect } from "next/navigation";
import LoginForm from "@/components/login-form";
import { getServerAccount } from "@/lib/server-session";

// Public route with a forward bounce: signed-in accounts never see the form.
export default async function LoginPage() {
  const account = await getServerAccount();
  if (account && !account.emailVerified) redirect("/verify-email");
  if (account) redirect(account.onboarded ? "/chat" : "/onboarding");
  return <LoginForm />;
}
