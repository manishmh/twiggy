"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useCart } from "@/components/cart-context";
import { formatTimestamp } from "@/lib/format";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  PinIcon,
  ShieldIcon,
} from "@/components/icons";

interface Preview {
  confirmationId: string | null;
  restaurantId: string;
  lines: { dishId: string; name: string; qty: number; unitPrice: number; lineTotal: number }[];
  total: number;
  etaMinutes: number;
  locationApproximate: boolean;
  checks: string[];
  needsHighValueConfirm: boolean;
  expiresAt: string | null;
}

export default function CheckoutClient() {
  const router = useRouter();
  const { cart, refresh } = useCart();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{ orderId: string; total: number; etaMinutes: number } | null>(null);

  const loadPreview = useCallback(
    async (acceptHighValue = false) => {
      setBusy(true);
      setError(null);
      setErrorCode(null);
      try {
        const res = await fetch("/api/preview", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ acceptHighValue }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setErrorCode(data?.error?.code ?? null);
          throw new Error(data?.error?.message ?? "Could not build a preview.");
        }
        setPreview(data.preview);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not build a preview.");
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  useEffect(() => {
    loadPreview(false);
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAddress(d?.profile?.addressLine ?? null))
      .catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function confirm() {
    if (!preview?.confirmationId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmationId: preview.confirmationId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not place the order.");
      setPlaced(data.order);
      await refresh();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not place the order.");
      // The cart may have changed or the preview expired — a fresh preview
      // is required either way.
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  if (placed) {
    return (
      <div className="mx-auto max-w-[680px] rounded-card border border-line bg-card p-8 text-center shadow-card">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-soft px-3.5 py-1.5 font-code text-xs font-bold text-leaf">
          <CheckIcon className="h-4 w-4" /> ORDER PLACED
        </span>
        <h1 className="mt-3 font-brand text-3xl font-medium tracking-[-0.02em]">Genie is on it.</h1>
        <p className="mt-2 text-muted">
          Order <span className="font-code font-bold text-ink">{placed.orderId.slice(0, 8)}</span> · Rs{" "}
          {placed.total} · arriving in ~{placed.etaMinutes} min
        </p>
        <div className="mt-6 grid gap-2">
          <Link
            href={`/orders/${placed.orderId}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-[15px] font-bold text-white transition-colors hover:bg-accent-deep"
          >
            Track order <ArrowRightIcon className="h-4 w-4" />
          </Link>
          <Link
            href="/explore"
            className="block rounded-xl border-[1.5px] border-line bg-paper px-4 py-3 text-center text-[15px] font-bold transition-colors hover:border-accent"
          >
            Back to Explore
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link href="/explore" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-accent">
        <ArrowLeftIcon className="h-4 w-4" /> Keep browsing
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-code text-[11px] font-bold uppercase tracking-[0.09em] text-accent">Final check</p>
          <h1 className="mt-1 font-brand text-3xl font-medium tracking-[-0.02em] sm:text-4xl">Review order</h1>
          <p className="mt-1.5 text-[15px] text-muted">
            Live cart and current prices — nothing is ordered until you confirm.
          </p>
        </div>
        <Link
          href="/chat"
          className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-4 py-2 text-sm font-bold transition-colors hover:border-accent"
        >
          Edit with Genie
        </Link>
      </div>

      {error && errorCode === "ADDRESS_REQUIRED" ? (
        <div role="alert" className="mt-5 rounded-card border border-gold/40 bg-gold-soft p-5">
          <p className="flex items-center gap-1.5 text-sm font-bold text-gold">
            <PinIcon className="h-4 w-4" /> Delivery address needed
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">
            We can&apos;t place this order without a drop-off address — a city alone isn&apos;t enough
            for the rider. Add one to your profile, then come back for a fresh preview.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/settings"
              className="inline-flex cursor-pointer items-center rounded-full bg-ink px-5 py-2 text-[13px] font-bold text-white transition-colors hover:bg-accent"
            >
              Add delivery address
            </Link>
            <button
              type="button"
              onClick={() => loadPreview(false)}
              disabled={busy}
              className="cursor-pointer rounded-full border-[1.5px] border-line bg-paper px-5 py-2 text-[13px] font-bold transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? "Working…" : "Retry preview"}
            </button>
          </div>
        </div>
      ) : error ? (
        <div role="alert" className="mt-5 rounded-card border border-clay/30 bg-clay-soft p-4">
          <p className="text-sm font-semibold text-clay">{error}</p>
          <button
            type="button"
            onClick={() => loadPreview(false)}
            disabled={busy}
            className="mt-2 cursor-pointer rounded-full bg-ink px-5 py-2 text-[13px] font-bold text-white transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Working…" : "Build a fresh preview"}
          </button>
        </div>
      ) : null}

      {!preview && !error && (
        <p className="mt-6 rounded-card border border-line bg-card p-8 text-center text-sm text-muted shadow-card">
          {busy ? "Building your preview…" : "Loading…"}
        </p>
      )}

      {preview && (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="rounded-card border border-line bg-card p-5 shadow-card sm:p-6">
            <h2 className="font-code text-[12px] font-bold uppercase tracking-[0.07em] text-muted">Items in this order</h2>
            <ul className="mt-3 grid list-none gap-2 p-0">
              {preview.lines.map((l) => (
                <li key={l.dishId} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-3 text-sm">
                  <span>
                    <span className="font-bold">{l.name}</span>{" "}
                    <span className="text-muted">× {l.qty}</span>
                    <span className="ml-2 text-xs text-faint">Rs {l.unitPrice} each</span>
                  </span>
                  <span className="font-code font-bold text-accent-deep">Rs {l.lineTotal}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-paper p-3.5">
                <p className="flex items-center gap-1.5 font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
                  <PinIcon className="h-3.5 w-3.5 text-accent" /> Deliver to
                </p>
                <p className="mt-1.5 text-sm font-semibold">{address || "Address on your profile"}
                  {!address && (
                    <> — <Link href="/settings" className="font-bold text-accent-deep underline underline-offset-2">add one</Link></>
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-paper p-3.5">
                <p className="flex items-center gap-1.5 font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
                  <ClockIcon className="h-3.5 w-3.5 text-accent" /> Estimated arrival
                </p>
                <p className="mt-1.5 text-sm font-semibold">
                  ~{preview.etaMinutes} min{preview.locationApproximate ? " (city-centre estimate)" : ""}
                </p>
              </div>
            </div>

            {preview.checks.filter((c) => c !== "cart is empty").length > 0 && (
              <div className="mt-4 rounded-xl border border-leaf/25 bg-leaf-soft/60 px-4 py-3">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.05em] text-leaf">
                  <ShieldIcon className="h-3.5 w-3.5" /> Guardrails verified
                </p>
                <ul className="mt-1 grid list-none gap-1 p-0">
                  {preview.checks.filter((c) => c !== "cart is empty").map((c) => (
                    <li key={c} className="flex items-center gap-1.5 text-xs text-ink">
                      <CheckIcon className="h-3.5 w-3.5 text-leaf" /> {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <aside className="rounded-card border-2 border-accent bg-card p-5 shadow-card sm:p-6">
            <p className="font-code text-[11px] font-bold uppercase tracking-[0.07em] text-accent">Confirm to place</p>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between text-muted">
                <span>Item total</span><span>Rs {preview.total}</span>
              </div>
              <div className="flex items-center justify-between border-t-2 border-ink pt-3 text-base font-bold">
                <span>To pay</span><span className="font-code text-xl">Rs {preview.total}</span>
              </div>
              <p className="text-[11px] text-faint">No hidden charges</p>
            </div>

            {preview.needsHighValueConfirm ? (
              <div className="mt-4 rounded-xl border border-gold/40 bg-gold-soft p-4">
                <p className="text-sm font-semibold text-gold">
                  This order is above Rs 2,000 — confirm the exact total once more to continue.
                </p>
                <button
                  type="button"
                  onClick={() => loadPreview(true)}
                  disabled={busy}
                  className="mt-3 w-full cursor-pointer rounded-xl bg-ink px-4 py-3 text-[15px] font-bold text-white transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? "Working…" : `Yes, I confirm Rs ${preview.total} →`}
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={confirm}
                  disabled={busy || !preview.confirmationId || !address}
                  className="mt-4 w-full cursor-pointer rounded-xl bg-accent px-4 py-3.5 text-[16px] font-bold text-white transition-colors hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? "Placing…" : `Confirm order · pay Rs ${preview.total}`}
                </button>
                {!address && (
                  <p role="note" className="mt-2 text-center text-xs font-semibold text-gold">
                    Add a delivery address in <Link href="/settings" className="underline underline-offset-2">settings</Link> to enable confirming.
                  </p>
                )}
              </>
            )}
            <p className="mt-2 text-center font-code text-[11px] text-faint">
              Single-use confirmation · expires {preview.expiresAt ? formatTimestamp(preview.expiresAt) : "soon"}
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
