import { redirect } from "next/navigation";
import { getServerAccount } from "@/lib/server-session";
import { listOrders } from "@/lib/commerce";
import OrdersClient from "@/components/orders-client";

export default async function OrdersPage() {
  const account = await getServerAccount();
  if (!account) redirect("/login?from=/orders");
  const r = await listOrders(account.userId);
  if (!r.ok) {
    return (
      <div className="rounded-card border border-line bg-card p-8 text-center shadow-card">
        <h1 className="font-brand text-3xl font-medium">My Orders</h1>
        <p role="alert" className="mt-2 text-sm text-clay">Could not load orders: {r.error.message}</p>
      </div>
    );
  }
  return <OrdersClient orders={r.data} />;
}
