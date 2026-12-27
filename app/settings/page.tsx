import { redirect } from "next/navigation";
import SettingsForm from "@/components/settings-form";
import { getServerAccount } from "@/lib/server-session";

// Account-only. Verification state is shown here but never blocks.
export default async function SettingsPage() {
  const account = await getServerAccount();
  if (!account) redirect("/login?from=/settings");
  return <SettingsForm />;
}
