"use client";

import Link from "next/link";
import { useState } from "react";
import { cartCount, useCart } from "@/components/cart-context";
import {
  ArrowRightIcon,
  BagIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  ShieldIcon,
  SparkleIcon,
  UtensilsIcon,
} from "@/components/icons";

function Stepper({ dishId, qty, name }: { dishId: string; qty: number; name: string }) {
  const { setQty, removeLine } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: number) {
    setBusy(true);
    setError(null);
    const r = next <= 0 ? await removeLine(dishId) : await setQty(dishId, next);
    if (!r.ok) setError(r.message);
    setBusy(false);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-1.5">
        <button
          type="button"
          aria-label={qty === 1 ? `Remove ${name}` : `Remove one ${name}`}
          disabled={busy}
          onClick={() => change(qty - 1)}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-line bg-paper text-base font-bold leading-none text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          −
        </button>
        <span className="min-w-6 text-center font-code text-sm font-bold" aria-live="polite">{qty}</span>
        <button
          type="button"
          aria-label={`Add one ${name}`}
          disabled={busy || qty >= 20}
          onClick={() => change(qty + 1)}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-line bg-paper text-base font-bold leading-none text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          +
        </button>
        <button
          type="button"
          aria-label={`Remove ${name} from cart`}
          disabled={busy}
          onClick={() => removeLine(dishId)}
          className="ml-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-faint transition-colors hover:bg-clay-soft hover:text-clay disabled:cursor-not-allowed disabled:opacity-40"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </span>
      {error && <span role="alert" className="max-w-[180px] text-right text-[11px] text-clay">{error}</span>}
    </div>
  );
}

export default function CartPanel({
  onNavigate,
  variant = "drawer",
}: {
  onNavigate?: () => void;
  variant?: "drawer" | "inline";
}) {
  const { cart, loading, notice, clear } = useCart();
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const count = cartCount(cart);
  const checks = (cart?.checks ?? []).filter((c) => c !== "cart is empty");
  const budget = typeof cart?.budget === "number" ? cart.budget : null;
  const overBudget = budget !== null && (cart?.total ?? 0) > budget;

  async function onClear() {
    setClearing(true);
    const r = await clear();
    setClearing(false);
    if (r.ok) setConfirmClear(false);
  }

  return (
    <div className={`flex ${variant === "drawer" ? "h-full flex-col" : "flex-col"}`}>
      <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-deep">
            <BagIcon className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-brand text-xl font-semibold leading-tight tracking-[-0.01em]">Your cart</h2>
            <p className="text-xs text-muted">
              {count > 0 ? `${count} item${count === 1 ? "" : "s"} · ${cart?.restaurantName ?? "Ready to review"}` : "Nothing added yet"}
            </p>
          </div>
        </div>
        {count > 0 &&
          (confirmClear ? (
            <span className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={onClear}
                disabled={clearing}
                className="cursor-pointer rounded-full bg-clay px-2.5 py-1 font-bold text-white disabled:opacity-50"
              >
                {clearing ? "…" : "Clear all"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="cursor-pointer rounded-full border border-line bg-paper px-2.5 py-1 font-semibold text-muted"
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="cursor-pointer bg-transparent p-1 text-xs font-semibold text-muted underline underline-offset-2 hover:text-clay"
            >
              Clear
            </button>
          ))}
      </div>

      {loading ? (
        <p className="mt-4 text-sm text-muted">Loading your cart…</p>
      ) : !cart || cart.lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-paper px-5 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <UtensilsIcon className="h-7 w-7" />
          </span>
          <p className="mt-4 font-brand text-xl font-semibold">Your cart is empty</p>
          <p className="mt-1 max-w-[240px] text-sm leading-relaxed text-muted">
            Pick a restaurant or tell Genie what you&apos;re craving. We&apos;ll keep everything here.
          </p>
          <div className="mt-5 grid w-full max-w-[220px] gap-2">
            <Link
              href="/explore"
              onClick={onNavigate}
              className="flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-deep"
            >
              Explore restaurants <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <Link
              href="/chat"
              onClick={onNavigate}
              className="flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-line bg-card px-4 py-2.5 text-sm font-bold transition-colors hover:border-accent"
            >
              <SparkleIcon className="h-4 w-4 text-accent" /> Ask Genie
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-1 flex-col">
          {/* Restaurant & ETA summary — answers "where from / how soon" up front */}
          <div className="rounded-xl border border-line bg-paper p-3">
            {cart.restaurantName ? (
              <p className="truncate text-[14px] font-bold">{cart.restaurantName}</p>
            ) : (
              <p className="text-[14px] font-bold">One restaurant order</p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              {cart.restaurantCuisine && <span>{cart.restaurantCuisine}</span>}
              {cart.etaMinutes !== null && (
                <span className="inline-flex items-center gap-1 font-semibold text-ink">
                  <ClockIcon className="h-3.5 w-3.5 text-accent" /> ~{cart.etaMinutes} min
                  {cart.locationApproximate ? " (city-centre estimate)" : ""}
                </span>
              )}
            </div>
          </div>

          <ul className="mt-3 grid list-none gap-2 p-0">
            {cart.lines.map((l) => (
              <li key={l.dishId} className="rounded-xl border border-line bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug">{l.name}</p>
                    <p className="mt-0.5 text-xs text-muted">Rs {l.unitPrice} each</p>
                  </div>
                  <span className="flex-none font-code text-sm font-bold text-accent-deep">Rs {l.lineTotal}</span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">Quantity</span>
                  <Stepper dishId={l.dishId} qty={l.qty} name={l.name} />
                </div>
              </li>
            ))}
          </ul>

          {notice && (
            <p role="status" className="mt-3 rounded-lg bg-gold-soft px-3 py-2 text-[13px] text-gold">
              {notice}
            </p>
          )}

          {overBudget && (
            <p role="alert" className="mt-3 rounded-lg bg-clay-soft px-3 py-2 text-[13px] font-semibold text-clay">
              Above your Rs {budget} budget — preview will block this order until the cart fits.
            </p>
          )}

          {checks.length > 0 && (
            <div className="mt-3 rounded-xl border border-leaf/25 bg-leaf-soft/60 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.05em] text-leaf">
                <ShieldIcon className="h-3.5 w-3.5" /> Guardrails checked
              </p>
              <ul className="mt-1 grid list-none gap-0.5 p-0">
                {checks.map((c) => (
                  <li key={c} className="flex items-center gap-1.5 text-xs text-ink">
                    <CheckIcon className="h-3.5 w-3.5 flex-none text-leaf" /> {c}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-auto pt-4">
            <div className="space-y-1.5 border-t border-line pt-3">
              <div className="flex justify-between text-sm text-muted">
                <span>Item total ({count} item{count === 1 ? "" : "s"})</span>
                <span>Rs {cart.total}</span>
              </div>
              {budget !== null && (
                <div className="flex justify-between text-xs text-muted">
                  <span>Your default budget</span>
                  <span className={overBudget ? "font-bold text-clay" : "font-semibold text-leaf"}>Rs {budget}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t-2 border-ink pt-2.5">
                <span className="font-bold">To pay</span>
                <span className="font-code text-lg font-bold">Rs {cart.total}</span>
              </div>
              <p className="text-[11px] text-faint">No hidden charges · exact total confirmed before ordering</p>
            </div>

            <div className="mt-3 grid gap-2">
              <Link
                href="/checkout"
                onClick={onNavigate}
                className="flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-[15px] font-bold text-white transition-colors hover:bg-accent-deep"
              >
                Review order <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                href="/chat"
                onClick={onNavigate}
                className="flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-line bg-paper px-4 py-2.5 text-sm font-bold transition-colors hover:border-accent"
              >
                <SparkleIcon className="h-4 w-4 text-accent" /> Edit with Genie
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
