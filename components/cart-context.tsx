"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

export interface CartLine {
  dishId: string;
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface CartState {
  restaurantId: string | null;
  restaurantName?: string | null;
  restaurantCuisine?: string | null;
  budget?: number | null;
  lines: CartLine[];
  total: number;
  etaMinutes: number | null;
  locationApproximate: boolean;
  checks: string[];
}

interface MutateResult {
  ok: boolean;
  message: string;
  skipped?: { name: string; reason: string }[];
}

interface CartResponse {
  cart?: CartState;
  error?: { message: string };
  added?: number;
  skipped?: { name: string; reason: string }[];
}

interface CartContextValue {
  cart: CartState | null;
  loading: boolean;
  notice: string | null;
  refresh: () => Promise<void>;
  add: (dishId: string, qty?: number) => Promise<MutateResult>;
  setQty: (dishId: string, qty: number) => Promise<MutateResult>;
  removeLine: (dishId: string) => Promise<MutateResult>;
  clear: () => Promise<MutateResult>;
  reorder: (orderId: string) => Promise<MutateResult>;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

// Server-side identity resolves bearer tokens before cookies. Once a signed-in
// account is detected, stick to cookies so a stale tasting token can never
// silently point the shared cart at another EvalUser.
let accountCookiePreferred = false;

/** Tasting sessions authenticate with a bearer token stored by the chat flow. */
function tastingHeaders(): Record<string, string> {
  if (accountCookiePreferred || typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem("twiggy_session");
    const token = raw ? (JSON.parse(raw) as { token?: unknown })?.token : null;
    if (typeof token === "string" && token.length > 0) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    /* account session uses cookies instead */
  }
  return {};
}

function clearStaleTastingToken() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("twiggy_session");
  } catch {
    /* ignore storage errors */
  }
}

async function callCart(url: string, method: string, body?: unknown): Promise<CartResponse> {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json", ...tastingHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as CartResponse | null;
  if (!res.ok) return { error: { message: data?.error?.message ?? "Cart request failed." } };
  return data ?? {};
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [cart, setCart] = useState<CartState | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      // Probe cookies first: if an account is signed in, it always wins over
      // any leftover eval token from a previous tasting session.
      const cookieRes = await fetch("/api/cart");
      if (cookieRes.ok) {
        accountCookiePreferred = true;
        clearStaleTastingToken();
        setCart(((await cookieRes.json()) as CartResponse).cart ?? null);
        setNotice(null);
        return;
      }
      const res = await fetch("/api/cart", { headers: tastingHeaders() });
      if (res.ok) {
        const data = (await res.json()) as CartResponse;
        setCart(data.cart ?? null);
        setNotice(null);
      } else if (res.status === 401) {
        setCart(null);
      }
    } catch {
      /* offline: keep last cart */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Cart changes can come from Genie tool calls or a saved profile (budget,
  // city, address), so listen for same-tab signals as well as refresh() calls.
  useEffect(() => {
    const onChanged = () => void refresh();
    window.addEventListener("twiggy:cart-changed", onChanged);
    window.addEventListener("twiggy:profile-changed", onChanged);
    return () => {
      window.removeEventListener("twiggy:cart-changed", onChanged);
      window.removeEventListener("twiggy:profile-changed", onChanged);
    };
  }, [refresh]);

  const mutate = useCallback(
    async (fn: () => Promise<CartResponse>): Promise<MutateResult> => {
      const r = await fn();
      if (r.error) return { ok: false, message: r.error.message };
      if (r.cart) setCart(r.cart);
      router.refresh();
      const skipped = r.skipped ?? [];
      const message =
        skipped.length > 0
          ? `Skipped: ${skipped.map((s) => `${s.name} (${s.reason})`).join("; ")}`
          : "Cart updated.";
      if (skipped.length > 0) setNotice(message);
      else setNotice(null);
      return { ok: true, message, skipped };
    },
    [router],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      loading,
      notice,
      refresh,
      add: (dishId, qty = 1) => mutate(() => callCart("/api/cart", "POST", { dishId, qty })),
      setQty: (dishId, qty) => mutate(() => callCart("/api/cart", "PATCH", { dishId, qty })),
      removeLine: (dishId) => mutate(() => callCart("/api/cart", "DELETE", { dishId })),
      clear: () => mutate(() => callCart("/api/cart", "DELETE")),
      reorder: (orderId) => mutate(() => callCart("/api/cart/reorder", "POST", { orderId })),
      drawerOpen,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
    }),
    [cart, loading, notice, refresh, mutate, drawerOpen],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}

export function cartCount(cart: CartState | null): number {
  return cart?.lines.reduce((s, l) => s + l.qty, 0) ?? 0;
}

/** Broadcast a cart refresh to the shared context after agent tool calls. */
export function signalCartChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("twiggy:cart-changed"));
}
