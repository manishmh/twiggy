"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/components/cart-context";
import type { RestaurantResult } from "@/lib/commerce";
import type { Preferences } from "@/lib/preferences";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  PinIcon,
  ShieldIcon,
  SlidersIcon,
  SparkleIcon,
  StarIcon,
  UtensilsIcon,
} from "@/components/icons";

const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const FILTER_KEYS = ["city", "cuisine", "diet", "rating", "band", "eta", "q"] as const;

function DishPick({ dishId, name, restaurantName }: { dishId: string; name: string; restaurantName: string }) {
  const { add } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onAdd() {
    setBusy(true);
    setError(null);
    const r = await add(dishId, 1);
    if (!r.ok) setError(r.message);
    setBusy(false);
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white p-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-bold">{name}</p>
        <p className="truncate text-xs text-muted">{restaurantName}</p>
        {error && <p role="alert" className="mt-1 text-xs text-clay">{error}</p>}
      </div>
      <button
        type="button"
        onClick={onAdd}
        disabled={busy}
        className="flex-none cursor-pointer rounded-full border-[1.5px] border-accent bg-accent-soft px-4 py-1.5 text-[13px] font-bold text-accent-deep transition-colors hover:bg-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy ? "…" : "+ Add"}
      </button>
    </div>
  );
}

export default function ExploreClient({
  city,
  cities,
  cuisines,
  diet,
  restaurants,
  prefs,
}: {
  city: string;
  cities: string[];
  cuisines: string[];
  diet: string;
  restaurants: RestaurantResult[];
  prefs: Preferences;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeCuisine = params.get("cuisine") ?? "";

  const activeFilters = FILTER_KEYS.filter((k) => {
    const v = params.get(k);
    if (!v) return false;
    if (k === "city") return v !== city;
    if (k === "diet") return v !== diet;
    return true;
  });

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.push(qs ? `/explore?${qs}` : "/explore");
  }

  const selectCls =
    "w-full cursor-pointer rounded-xl border-[1.5px] border-line bg-paper px-3 py-2 text-[14px] font-medium focus:border-accent focus:outline-none";

  return (
    <div>
      {/* Compact hero: delivery context + title on one tight band */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-code text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
            <PinIcon className="h-3.5 w-3.5" /> {city} · <span className="capitalize">{diet}</span> diet
            <ShieldIcon className="h-3.5 w-3.5 text-leaf" />
          </p>
          <h1 className="mt-0.5 font-brand text-[26px] font-medium leading-tight tracking-[-0.02em] sm:text-3xl">
            Explore restaurants
          </h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Real menus, honest ETAs, every guardrail checked before you order.
          </p>
        </div>
        <Link
          href="/chat"
          className="inline-flex flex-none items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-[13px] font-bold text-white transition-colors hover:bg-accent-deep"
        >
          <SparkleIcon className="h-4 w-4" /> Ask Genie
        </Link>
      </div>

      {prefs.hasHistory && prefs.favoriteDishes.length > 0 && (
        <section aria-label="Picked for you" className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-code text-[11px] font-bold uppercase tracking-[0.07em] text-muted">
              Picked for you
            </h2>
            <span className="text-xs text-faint">Checked against your diet &amp; allergens</span>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {prefs.favoriteDishes.slice(0, 4).map((d) => (
              <DishPick key={d.dishId} dishId={d.dishId} name={d.name} restaurantName={d.restaurantName} />
            ))}
          </div>
        </section>
      )}

      {/* Slim always-on filter bar; full filters collapse behind one toggle */}
      <form
        className="mt-4 rounded-card border border-line bg-card p-2.5 shadow-card sm:p-3"
        onSubmit={(e) => {
          e.preventDefault();
          setFilter("q", q.trim());
        }}
        aria-label="Restaurant filters"
      >
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search restaurants…"
            aria-label="Search restaurants"
            className="min-w-[160px] flex-1 rounded-xl border-[1.5px] border-line bg-paper px-3 py-2 text-[14px] focus:border-accent focus:outline-none"
          />
          <select
            value={params.get("city") ?? city}
            onChange={(e) => setFilter("city", e.target.value)}
            aria-label="City"
            className="w-auto cursor-pointer rounded-xl border-[1.5px] border-line bg-paper px-3 py-2 text-[13px] font-medium focus:border-accent focus:outline-none"
          >
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            aria-controls="explore-filter-panel"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] px-3.5 py-2 text-[13px] font-bold transition-colors ${
              filtersOpen || activeFilters.length > 0
                ? "border-accent bg-accent-soft text-accent-deep"
                : "border-line bg-paper hover:border-accent"
            }`}
          >
            <SlidersIcon className="h-4 w-4" />
            Filters
            {activeFilters.length > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 font-code text-[10px] text-white">
                {activeFilters.length}
              </span>
            )}
            <ChevronDownIcon className={`h-3.5 w-3.5 transition-transform ${filtersOpen ? "rotate-180" : ""}`} />
          </button>
          <button
            type="submit"
            className="cursor-pointer rounded-xl bg-ink px-4 py-2 text-[13px] font-bold text-white transition-colors hover:bg-accent"
          >
            Search
          </button>
        </div>

        {filtersOpen && (
          <div id="explore-filter-panel" className="mt-3 border-t border-line pt-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="grid gap-1 text-[13px] font-semibold">
                <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Cuisine</span>
                <select value={activeCuisine} onChange={(e) => setFilter("cuisine", e.target.value)} className={selectCls}>
                  <option value="">All cuisines</option>
                  {cuisines.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-[13px] font-semibold">
                <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Diet</span>
                <select value={params.get("diet") ?? diet} onChange={(e) => setFilter("diet", e.target.value)} className={selectCls}>
                  {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-[13px] font-semibold">
                <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Min rating</span>
                <select value={params.get("rating") ?? ""} onChange={(e) => setFilter("rating", e.target.value)} className={selectCls}>
                  <option value="">Any rating</option>
                  <option value="4">4.0 &amp; up</option>
                  <option value="4.5">4.5 &amp; up</option>
                </select>
              </label>
              <label className="grid gap-1 text-[13px] font-semibold">
                <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Price band · ETA</span>
                <div className="flex gap-2">
                  <select
                    value={params.get("band") ?? ""}
                    onChange={(e) => setFilter("band", e.target.value)}
                    aria-label="Maximum price band"
                    className={selectCls}
                  >
                    <option value="">Any price</option>
                    <option value="1">₹</option>
                    <option value="2">up to ₹₹</option>
                    <option value="3">up to ₹₹₹</option>
                  </select>
                  <select
                    value={params.get("eta") ?? ""}
                    onChange={(e) => setFilter("eta", e.target.value)}
                    aria-label="Maximum delivery time"
                    className={selectCls}
                  >
                    <option value="">Any ETA</option>
                    <option value="30">≤ 30 min</option>
                    <option value="45">≤ 45 min</option>
                    <option value="60">≤ 60 min</option>
                  </select>
                </div>
              </label>
            </div>

            {cuisines.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-code text-[10px] font-bold uppercase tracking-[0.06em] text-faint">Cuisines</span>
                {cuisines.slice(0, 10).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={activeCuisine === c}
                    onClick={() => setFilter("cuisine", activeCuisine === c ? "" : c)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      activeCuisine === c
                        ? "border-accent bg-accent-soft text-accent-deep"
                        : "border-line bg-paper text-muted hover:border-accent hover:text-ink"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 flex justify-end">
              <Link href="/explore" className="rounded-full border-[1.5px] border-line bg-paper px-4 py-1.5 text-xs font-bold transition-colors hover:border-accent">
                Reset filters
              </Link>
            </div>
          </div>
        )}
      </form>

      {/* Active filters stay visible even when the panel is collapsed */}
      {activeFilters.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {activeFilters.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k, "")}
              aria-label={`Remove ${k} filter`}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-xs font-semibold capitalize text-accent-deep hover:border-accent"
            >
              {k}: {params.get(k)} <CloseIcon className="h-3 w-3" />
            </button>
          ))}
          <Link href="/explore" className="px-1 text-xs font-semibold text-muted underline underline-offset-2 hover:text-accent">
            clear all
          </Link>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span className="font-code font-bold text-ink" aria-live="polite">{restaurants.length} places</span>
        <span className="inline-flex items-center gap-1"><ClockIcon className="h-3.5 w-3.5 text-accent" /> ETA = prep + travel</span>
        <span>* city-centre estimate</span>
      </div>

      {restaurants.length === 0 ? (
        <div className="mt-3 rounded-card border border-dashed border-line bg-card p-10 text-center shadow-card">
          <p className="font-brand text-xl font-medium">Nothing matches those filters.</p>
          <p className="mt-1 text-sm text-muted">Try widening the rating, price, or delivery time.</p>
          <Link href="/explore" className="mt-4 inline-block rounded-full bg-ink px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent">
            Clear all filters
          </Link>
        </div>
      ) : (
        <ul className="mt-3 grid list-none gap-3.5 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {restaurants.map((r) => (
            <li key={r.id}>
              <Link
                href={`/explore/${r.id}`}
                className={`group flex h-full flex-col overflow-hidden rounded-card border bg-card shadow-card transition-all hover:-translate-y-0.5 hover:border-accent hover:shadow-[0_12px_32px_-16px_rgba(38,33,26,0.35)] ${
                  r.isOpen ? "border-line" : "border-line opacity-80"
                }`}
                aria-label={`${r.name}${r.isOpen ? "" : " (closed)"}`}
              >
                <div className="flex items-center justify-between gap-3 border-b border-line bg-gradient-to-br from-accent-soft via-paper to-card px-4 py-4">
                  <div className="min-w-0">
                    <span className="font-code text-[10px] font-bold uppercase tracking-[0.08em] text-accent-deep">
                      {r.cuisine}
                    </span>
                    <p className="mt-0.5 truncate font-brand text-[20px] font-semibold tracking-[-0.01em]">{r.name}</p>
                  </div>
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-card text-accent shadow-sm">
                    <UtensilsIcon className="h-5 w-5" />
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-soft px-2.5 py-1 font-code text-xs font-bold text-leaf">
                      <StarIcon className="h-3.5 w-3.5" /> {r.rating.toFixed(1)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">
                      <ClockIcon className="h-3.5 w-3.5 text-accent" /> ~{r.etaMinutes} min{r.locationApproximate ? "*" : ""}
                    </span>
                    <span className="text-muted">{"₹".repeat(Math.max(1, Math.min(4, r.priceBand)))}</span>
                    <span className={`ml-auto rounded-full px-2.5 py-1 font-code text-[10px] font-bold ${r.isOpen ? "bg-leaf-soft text-leaf" : "bg-clay-soft text-clay"}`}>
                      {r.isOpen ? "OPEN" : "CLOSED"}
                    </span>
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 border-t border-dashed border-line pt-3 text-[13px] font-bold text-accent-deep">
                    View menu <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
