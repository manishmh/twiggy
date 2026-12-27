"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart-context";
import type { MenuDish } from "@/lib/commerce";
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, ShieldIcon, StarIcon, UtensilsIcon } from "@/components/icons";

function VegDot({ vegType }: { vegType: string }) {
  const color = vegType === "veg" ? "border-leaf" : vegType === "egg" ? "border-gold" : "border-clay";
  const fill = vegType === "veg" ? "bg-leaf" : vegType === "egg" ? "bg-gold" : "bg-clay";
  return (
    <span className={`mt-1 inline-flex h-4 w-4 flex-none items-center justify-center rounded-[4px] border-2 ${color}`} aria-label={vegType} role="img">
      <span className={`h-1.5 w-1.5 rounded-full ${fill}`} />
    </span>
  );
}

function DishRow({
  dish,
  isOpen,
  userAllergens,
  qty,
}: {
  dish: MenuDish;
  isOpen: boolean;
  userAllergens: string[];
  qty: number;
}) {
  const { add, setQty } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const conflictAllergen = dish.allergens.find((a) => userAllergens.includes(a));
  const blockedReason = !isOpen
    ? "Restaurant is closed"
    : !dish.dietAllowed
      ? "Not for your diet"
      : conflictAllergen
        ? `Contains ${conflictAllergen}`
        : null;

  async function mutate(fn: () => Promise<{ ok: boolean; message: string }>) {
    setBusy(true);
    setError(null);
    const r = await fn();
    if (!r.ok) setError(r.message);
    setBusy(false);
  }

  return (
    <li className={`rounded-card border bg-white p-4 transition-colors ${blockedReason ? "border-line opacity-75" : "border-line hover:border-accent/50"}`}>
      <div className="flex items-start gap-3">
        <VegDot vegType={dish.vegType} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[15px] font-bold leading-snug">{dish.name}</p>
            <p className="flex-none font-code text-sm font-bold text-accent-deep">Rs {dish.price}</p>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1 font-semibold text-leaf">
              <StarIcon className="h-3.5 w-3.5" /> {dish.rating.toFixed(1)}
            </span>
            <span className="inline-flex items-center gap-1">
              <ClockIcon className="h-3.5 w-3.5 text-accent" /> ~{dish.prepMinutes} min prep
            </span>
            <span>spice {dish.spiceLevel}/5</span>
            {dish.jainFriendly && <span className="rounded-full bg-leaf-soft px-2 py-0.5 font-semibold text-leaf">Jain-friendly</span>}
            {dish.allergens.length > 0 && <span>contains {dish.allergens.join(", ")}</span>}
          </div>
          <div className="mt-3">
            {blockedReason ? (
              <span className="inline-block rounded-full bg-clay-soft px-3 py-1 text-xs font-bold text-clay">
                {blockedReason}
              </span>
            ) : qty === 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => mutate(() => add(dish.id, 1))}
                className="cursor-pointer rounded-full border-[1.5px] border-accent bg-accent-soft px-4 py-1.5 text-[13px] font-bold text-accent-deep transition-colors hover:bg-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? "…" : "+ Add"}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={`Remove one ${dish.name}`}
                  disabled={busy}
                  onClick={() => mutate(() => setQty(dish.id, qty - 1))}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-accent bg-accent text-lg font-bold leading-none text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>
                <span className="min-w-6 text-center font-code text-sm font-bold" aria-live="polite">{qty}</span>
                <button
                  type="button"
                  aria-label={`Add one ${dish.name}`}
                  disabled={busy || qty >= 20}
                  onClick={() => mutate(() => add(dish.id, 1))}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-accent bg-accent text-lg font-bold leading-none text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </span>
            )}
            {error && <p role="alert" className="mt-1.5 text-xs text-clay">{error}</p>}
          </div>
        </div>
      </div>
    </li>
  );
}

export default function MenuClient({
  header,
  dishes,
  diet,
  userAllergens,
}: {
  header: { id: string; name: string; city: string; cuisine: string; rating: number; priceBand: number; isOpen: boolean };
  dishes: MenuDish[];
  diet: string;
  userAllergens: string[];
}) {
  const { cart } = useCart();
  const qtyOf = (dishId: string) => cart?.lines.find((l) => l.dishId === dishId)?.qty ?? 0;
  const otherRestaurant = cart?.restaurantId && cart.restaurantId !== header.id;

  return (
    <div>
      <Link href="/explore" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-accent">
        <ArrowLeftIcon className="h-4 w-4" /> All restaurants
      </Link>
      <div className="mt-3 overflow-hidden rounded-card border border-line bg-card shadow-card">
        <div className="flex items-center gap-3 border-b border-line bg-gradient-to-br from-accent-soft via-paper to-card px-5 py-4">
          <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-card text-accent shadow-sm">
            <UtensilsIcon className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-code text-[10px] font-bold uppercase tracking-[0.08em] text-accent-deep">
              {header.cuisine} · {header.city}
            </p>
            <h1 className="mt-0.5 truncate font-brand text-3xl font-medium tracking-[-0.02em]">{header.name}</h1>
          </div>
          <span className={`flex-none rounded-full px-3 py-1 font-code text-xs font-bold ${header.isOpen ? "bg-leaf-soft text-leaf" : "bg-clay-soft text-clay"}`}>
            {header.isOpen ? "OPEN" : "CLOSED"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 text-[13px] text-muted">
          <span className="inline-flex items-center gap-1 font-semibold text-leaf">
            <StarIcon className="h-4 w-4" /> {header.rating.toFixed(1)}
          </span>
          <span>{"₹".repeat(Math.max(1, Math.min(4, header.priceBand)))}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-ink">
            <ShieldIcon className="h-4 w-4 text-leaf" /> Menu shown for <span className="capitalize">{diet}</span> diet
            {userAllergens.length > 0 ? ` · avoiding ${userAllergens.join(", ")}` : ""}
          </span>
        </div>
        {!header.isOpen && (
          <p role="note" className="mx-5 mb-5 rounded-xl bg-clay-soft px-4 py-3 text-sm font-semibold text-clay">
            This restaurant is closed and cannot accept orders right now.
          </p>
        )}
        {otherRestaurant && (
          <div className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/40 bg-gold-soft px-4 py-3 text-sm text-gold">
            <span>Your cart holds items from another restaurant — clear it to order here.</span>
            <Link href="/chat" className="inline-flex items-center gap-1 font-bold text-accent-deep hover:text-accent">
              Ask Genie <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between">
        <h2 className="font-code text-[12px] font-bold uppercase tracking-[0.07em] text-muted">
          Menu · {dishes.length} dishes
        </h2>
        <span className="text-xs text-faint">Prices and prep times from the live catalogue</span>
      </div>
      <ul className="mt-3 grid list-none gap-3 p-0 md:grid-cols-2">
        {dishes.map((d) => (
          <DishRow key={d.id} dish={d} isOpen={header.isOpen} userAllergens={userAllergens} qty={qtyOf(d.id)} />
        ))}
      </ul>
    </div>
  );
}
