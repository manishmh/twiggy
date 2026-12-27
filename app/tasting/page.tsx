import { redirect } from "next/navigation";
import TastingForm from "@/components/tasting-form";
import { getServerAccount } from "@/lib/server-session";

// Public route, but pointless for accounts: they already have a profile.
export default async function TastingPage() {
  const account = await getServerAccount();
  if (account) redirect("/chat");
  return <TastingForm />;
}
