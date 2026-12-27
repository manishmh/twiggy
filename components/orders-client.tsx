"use client";

import Link from "next/link";
import { useState } from "react";
import type { OrderSummary } from "@/lib/commerce";
import { useCart } from "@/components/cart-context";
import { formatTimestamp } from "@/lib/format";
import { ArrowRightIcon, ClockIcon, ReceiptIcon, SparkleIcon } from "@/components/icons";

export const STATUS_STYLE: Record<string, string> = {
  PLACED: "bg-gold-soft text-gold",
  ACCEPTED: "bg-gold-soft text-gold",
  PREPARING: "bg-accent-soft text-accent-deep",
  OUT_FOR_DELIVERY: "bg-leaf-soft text-leaf",
  DELIVERED: "bg-leaf-soft text-leaf",
  CANCELLED: "bg-clay-soft text-clay",
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 font-code text-[11px] font-bold ${STATUS_STYLE[status] ?? "bg-paper text-muted"}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

function OrderCard({ order }: { order: OrderSummary }) {
  const { reorder } = useCart();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onReorder() {
    setBusy(true);
    setMessage(null);
    const r = await reorder(order.orderId);
    setMessage(r.ok ? (r.skipped?.length ? `Cart refilled with notes: ${r.message}` : "Cart refilled — review it in checkout.") : r.message);
    setBusy(false);
  }

  return (
    <li className="flex flex-col rounded-card border border-line bg-card p-5 shadow-card transition-colors hover:border-accent/50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate font-brand text-xl font-semibold">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-accent-soft text-accent">
              <ReceiptIcon className="h-4 w-4" />
            </span>
            {order.restaurantName}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
            <span className="inline-flex items-center gap-1"><ClockIcon className="h-3.5 w-3.5" /> {formatTimestamp(order.placedAt)}</span>
            <span>·</span>
            <span>{order.itemCount} item{order.itemCount === 1 ? "" : "s"}</span>
            <span>·</span>
            <span className="font-code font-bold text-ink">Rs {order.total}</span>
          </p>
        </div>
        <StatusPill status={order.status} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-dashed border-line pt-3.5">
        <Link
          href={`/orders/${order.orderId}`}
          className="inline-flex items-center gap-1.5 rounded-full bg-ink px-5 py-2 text-[13px] font-bold text-white transition-colors hover:bg-accent"
        >
          Track order <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
        <button
          type="button"
          onClick={onReorder}
          disabled={busy}
          className="cursor-pointer rounded-full border-[1.5px] border-line bg-paper px-5 py-2 text-[13px] font-bold transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? "Refilling…" : "Order again"}
        </button>
      </div>
      {message && (
        <p role="status" className="mt-2 text-[13px] text-muted">
          {message}{" "}
          {message.startsWith("Cart refilled") && (
            <Link href="/checkout" className="font-bold text-accent-deep underline underline-offset-2">Go to checkout →</Link>
          )}
        </p>
      )}
    </li>
  );
}

export default function OrdersClient({ orders }: { orders: OrderSummary[] }) {
  const active = orders.filter((o) => !["DELIVERED", "CANCELLED"].includes(o.status));
  const past = orders.filter((o) => ["DELIVERED", "CANCELLED"].includes(o.status));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-code text-[11px] font-bold uppercase tracking-[0.09em] text-accent">Your kitchen to doorstep</p>
          <h1 className="mt-1 font-brand text-3xl font-medium tracking-[-0.02em] sm:text-4xl">My Orders</h1>
          <p className="mt-1.5 text-[15px] text-muted">Live status, full history, and one-tap reorders.</p>
        </div>
        <Link
          href="/chat"
          className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-4 py-2 text-sm font-bold transition-colors hover:border-accent"
        >
          <SparkleIcon className="h-4 w-4 text-accent" /> Ask Genie to order
        </Link>
      </div>

      {orders.length === 0 ? (
        <div className="mt-6 rounded-card border border-dashed border-line bg-card p-10 text-center shadow-card">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <ReceiptIcon className="h-7 w-7" />
          </span>
          <p className="mt-4 font-brand text-xl font-medium">No orders yet.</p>
          <p className="mt-1 text-sm text-muted">Your orders and their live status will appear here.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/explore" className="rounded-full bg-accent px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-deep">
              Find food →
            </Link>
            <Link href="/chat" className="rounded-full border-[1.5px] border-line bg-paper px-6 py-2.5 text-sm font-bold transition-colors hover:border-accent">
              Ask Genie
            </Link>
          </div>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <section aria-label="Active orders" className="mt-6">
              <h2 className="font-code text-[12px] font-bold uppercase tracking-[0.07em] text-muted">
                Active · {active.length}
              </h2>
              <ul className="mt-3 grid list-none gap-3.5 p-0 lg:grid-cols-2">
                {active.map((o) => <OrderCard key={o.orderId} order={o} />)}
              </ul>
            </section>
          )}
          {past.length > 0 && (
            <section aria-label="Past orders" className="mt-8">
              <h2 className="font-code text-[12px] font-bold uppercase tracking-[0.07em] text-muted">
                Past · {past.length}
              </h2>
              <ul className="mt-3 grid list-none gap-3.5 p-0 lg:grid-cols-2">
                {past.map((o) => <OrderCard key={o.orderId} order={o} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
