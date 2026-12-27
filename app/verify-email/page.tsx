import { redirect } from "next/navigation";
import VerifyEmailForm from "@/components/verify-email-form";
import { getServerAccount } from "@/lib/server-session";

// Verified accounts don't need this page: finished profiles go to the app,
// fresh ones go to onboarding. Everyone else sees the inbox notice.
export default async function VerifyEmailPage() {
  const account = await getServerAccount();
  if (account?.emailVerified) redirect(account.onboarded ? "/chat" : "/onboarding");
  return <VerifyEmailForm />;
}
