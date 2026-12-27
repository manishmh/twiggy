import { notFound, redirect } from "next/navigation";
import { getServerAccount } from "@/lib/server-session";
import { trackOrder } from "@/lib/commerce";
import OrderTracker from "@/components/order-tracker";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const account = await getServerAccount();
  if (!account) redirect("/login");
  const { id } = await params;
  const r = await trackOrder(account.userId, id);
  if (!r.ok) notFound();
  return <OrderTracker initial={r.data} />;
}
