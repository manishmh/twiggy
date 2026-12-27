"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { TrackedOrder } from "@/lib/commerce";
import { useCart } from "@/components/cart-context";
import { StatusPill } from "@/components/orders-client";
import { formatTimestamp } from "@/lib/format";
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, ReceiptIcon, RefreshIcon } from "@/components/icons";

const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
const CANCELLABLE = ["PLACED", "ACCEPTED", "PREPARING"];

export default function OrderTracker({ initial }: { initial: TrackedOrder }) {
  const { reorder: refillCart } = useCart();
  const [order, setOrder] = useState<TrackedOrder>(initial);
  const [live, setLive] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  // Live status via SSE with native auto-reconnect; a manual refresh is
  // always available as the fallback, and terminal states stop the stream.
  useEffect(() => {
    if (["DELIVERED", "CANCELLED"].includes(initial.status)) return;
    const es = new EventSource(`/api/orders/${initial.orderId}/events`);
    esRef.current = es;
    es.addEventListener("status", (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as TrackedOrder;
        setOrder(data);
        setLive(true);
        setStreamError(null);
      } catch {
        /* malformed frame: keep last known state */
      }
    });
    es.addEventListener("error", (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data);
        setStreamError(data?.message ?? "Stream error.");
      } catch {
        setStreamError("Live updates paused — refresh to catch up.");
      }
    });
    es.onerror = () => setLive(false);
    es.onopen = () => {
      setLive(true);
      setStreamError(null);
    };
    return () => {
      es.close();
      esRef.current = null;
    };
  }, [initial.orderId, initial.status]);

  async function refresh() {
    try {
      const res = await fetch(`/api/orders/${initial.orderId}`);
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setOrder(data.order);
        setStreamError(null);
      } else {
        setStreamError(data?.error?.message ?? "Could not refresh.");
      }
    } catch {
      setStreamError("Could not refresh.");
    }
  }

  async function cancel() {
    setActing(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/orders/${initial.orderId}/cancel`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not cancel.");
      setOrder((o) => ({ ...o, status: "CANCELLED" }));
      setActionMsg("Order cancelled.");
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Could not cancel.");
    } finally {
      setActing(false);
    }
  }

  async function onReorder() {
    setActing(true);
    setActionMsg(null);
    const r = await refillCart(initial.orderId);
    setActionMsg(r.ok ? "Cart refilled — review it in checkout." : r.message);
    setActing(false);
  }

  const stageIdx = order.status === "CANCELLED" ? -1 : STAGES.indexOf(order.status as (typeof STAGES)[number]);

  return (
    <div className="mx-auto max-w-[880px]">
      <Link href="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-accent">
        <ArrowLeftIcon className="h-4 w-4" /> All orders
      </Link>
      <div className="mt-3 overflow-hidden rounded-card border border-line bg-card shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-gradient-to-br from-accent-soft via-paper to-card px-5 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-card text-accent shadow-sm">
              <ReceiptIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="font-code text-[10px] font-bold uppercase tracking-[0.08em] text-accent-deep">Live order tracking</p>
              <h1 className="mt-0.5 font-brand text-2xl font-medium tracking-[-0.01em]">
                Order {order.orderId.slice(0, 8)}
              </h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
                <span>{formatTimestamp(order.placedAt)}</span>
                <span>·</span>
                <span className="font-code font-bold text-ink">Rs {order.total}</span>
                {order.etaMinutes !== null && (
                  <span className="inline-flex items-center gap-1 font-semibold text-ink">
                    <ClockIcon className="h-3.5 w-3.5 text-accent" /> ETA ~{order.etaMinutes} min
                  </span>
                )}
              </p>
            </div>
          </div>
          <StatusPill status={order.status} />
        </div>

        <div className="flex flex-wrap items-center gap-2 px-5 py-3.5 sm:px-6">
          <span className={`h-2 w-2 rounded-full ${live ? "bg-leaf" : "bg-faint"}`} aria-hidden="true" />
          <span className="text-[13px] font-semibold text-muted">{live ? "Live updates connected" : "Updating paused"}</span>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex cursor-pointer items-center gap-1 bg-transparent p-0 text-[13px] font-semibold text-accent-deep underline underline-offset-2 hover:text-accent"
          >
            <RefreshIcon className="h-3.5 w-3.5" /> Refresh now
          </button>
        </div>
        <div className="border-t border-line px-5 pb-5 pt-3 sm:px-6 sm:pb-6">
        {streamError && (
          <p role="status" className="mt-2 rounded-lg bg-gold-soft px-3 py-2 text-[13px] text-gold">{streamError}</p>
        )}

        {order.status === "CANCELLED" ? (
          <p className="mt-4 rounded-xl bg-clay-soft p-4 text-center text-sm font-bold text-clay">
            This order was cancelled.
          </p>
        ) : (
          <ol className="mt-4 grid list-none gap-0 p-0" aria-label="Order progress">
            {STAGES.map((s, i) => {
              const doneStage = i < stageIdx;
              const now = i === stageIdx;
              return (
                <li key={s} className="flex gap-3">
                  <span className="flex flex-col items-center" aria-hidden="true">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        doneStage ? "bg-leaf text-white" : now ? "bg-accent text-white" : "border-[1.5px] border-line bg-paper text-faint"
                      }`}
                    >
                      {doneStage ? "✓" : i + 1}
                    </span>
                    {i < STAGES.length - 1 && <span className={`h-4 w-0.5 ${doneStage ? "bg-leaf" : "bg-line"}`} />}
                  </span>
                  <span className={`pb-3 text-sm ${now ? "font-bold" : doneStage ? "font-semibold text-muted" : "text-faint"}`}>
                    {s.replaceAll("_", " ")}
                    {now && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-deep">NOW</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        <h2 className="mb-2 mt-4 font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">Items</h2>
        <ul className="grid list-none gap-1.5 p-0">
          {order.items.map((i) => (
            <li key={i.dishId} className="flex items-center justify-between gap-2 text-sm">
              <span><b>{i.name}</b> <span className="text-muted">× {i.qty}</span></span>
              <span className="font-code font-bold">Rs {i.price}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap gap-2">
          {CANCELLABLE.includes(order.status) && (
            <button
              type="button"
              onClick={cancel}
              disabled={acting}
              className="cursor-pointer rounded-full border-[1.5px] border-clay bg-clay-soft px-5 py-2 text-[13px] font-bold text-clay transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {acting ? "Working…" : "Cancel order"}
            </button>
          )}
          <button
            type="button"
            onClick={onReorder}
            disabled={acting}
            className="cursor-pointer rounded-full bg-ink px-5 py-2 text-[13px] font-bold text-white transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {acting ? "Working…" : "Order again"}
          </button>
        </div>
        {actionMsg && (
          <p role="status" className="mt-2 text-[13px] text-muted">
            {actionMsg}{" "}
            {actionMsg.startsWith("Cart refilled") && (
              <Link href="/checkout" className="inline-flex items-center gap-1 font-bold text-accent-deep underline underline-offset-2">
                Go to checkout <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            )}
          </p>
        )}
        </div>
      </div>
    </div>
  );
}
