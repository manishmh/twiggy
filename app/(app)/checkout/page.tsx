import { redirect } from "next/navigation";
import CheckoutClient from "@/components/checkout-client";
import { getServerAccount } from "@/lib/server-session";

export default async function CheckoutPage() {
  const account = await getServerAccount();
  if (!account) redirect("/login?from=/checkout");
  return <CheckoutClient />;
}
