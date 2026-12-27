"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useCart } from "@/components/cart-context";
import { signalProfileChanged } from "@/lib/use-session";
import { SpinnerIcon } from "@/components/icons";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];

export default function SettingsForm() {
  const router = useRouter();
  const { refresh: refreshCart } = useCart();
  const [email, setEmail] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState({ city: "Bengaluru", diet: "veg", allergens: [] as string[], budget: "", address: "" });
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [savedError, setSavedError] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [s, p] = await Promise.all([
          fetch("/api/auth/get-session").then((r) => r.json().catch(() => null)),
          fetch("/api/profile").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (s?.user) {
          setEmail(s.user.email ?? null);
          setVerified(Boolean(s.user.emailVerified));
        }
        if (p?.profile) {
          setProfile({
            city: p.profile.city,
            diet: p.profile.diet,
            allergens: p.profile.allergens ?? [],
            budget: p.profile.budget == null ? "" : String(p.profile.budget),
            address: p.profile.addressLine ?? "",
          });
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const toggle = (a: string) =>
    setProfile((p) => ({
      ...p,
      allergens: p.allergens.includes(a) ? p.allergens.filter((x) => x !== a) : [...p.allergens, a],
    }));

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSavedNote(null);
    setSavedError(false);
    try {
      const body: Record<string, unknown> = {
        city: profile.city,
        diet: profile.diet,
        allergens: profile.allergens,
      };
      if (profile.budget.trim() !== "") {
        const n = Number(profile.budget);
        if (!Number.isFinite(n) || n <= 0) throw new Error("Budget must be a positive number.");
        body.budget = n;
      } else {
        body.budget = null;
      }
      if (profile.address.trim() !== "") body.addressLine = profile.address.trim();
      else body.addressLine = null;
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not save.");
      // Push the saved profile everywhere immediately: topbar chip, cart
      // budget/ETA, and server-rendered pages (Explore, Genie, Orders).
      signalProfileChanged();
      void refreshCart();
      router.refresh();
      setSavedNote("Saved — Explore, Genie, cart, and orders now use your updated profile.");
    } catch (err) {
      setSavedError(true);
      setSavedNote(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  async function resend() {
    if (!email) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/send-verification-email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, callbackURL: "/verify-email" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message ?? "Could not resend the email.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend the email.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await authClient.signOut();
    } finally {
      router.replace("/");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-code text-[11px] font-bold uppercase tracking-[0.09em] text-accent">Your delivery identity</p>
          <h1 className="mt-1 font-brand text-3xl font-medium tracking-[-0.02em] sm:text-4xl">Profile</h1>
          <p className="mt-1.5 text-[15px] text-muted">Account, verification, and the taste profile every surface cooks from.</p>
        </div>
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-4 py-2 text-sm font-bold transition-colors hover:border-accent"
        >
          My orders
        </Link>
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-muted">Loading…</p>
      ) : (
        <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">
          <section aria-label="Session" className="rounded-card border border-line bg-card p-5 shadow-card lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">Session</h2>
                <p className="mt-1 text-sm text-muted">
                  Signed in as <span className="font-semibold text-ink">{email ?? "your account"}</span>. Signing out ends this session on this device.
                </p>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="cursor-pointer rounded-xl bg-clay px-6 py-2.5 text-sm font-bold text-white transition-colors hover:brightness-95"
              >
                Sign out
              </button>
            </div>
          </section>
          <section aria-label="Account" className="rounded-card border border-line bg-card p-5 shadow-card">
            <h2 className="font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">Account</h2>
            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3.5">
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{email}</span>
              {verified ? (
                <span className="flex-none rounded-full bg-leaf-soft px-3 py-1 text-xs font-bold text-leaf">✓ confirmed</span>
              ) : (
                <span className="flex-none rounded-full bg-gold-soft px-3 py-1 text-xs font-bold text-gold">not confirmed</span>
              )}
            </div>
            {!verified && (
              <div className="mt-3">
                <p className="mb-2 text-sm leading-relaxed text-muted">
                  Confirming is optional and never blocks ordering — it just proves the address is yours.
                </p>
                {sent ? (
                  <p role="status" className="rounded-lg bg-leaf-soft px-3.5 py-2.5 text-sm text-leaf">
                    A fresh link is on its way — check your inbox.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={resend}
                    disabled={busy}
                    className="cursor-pointer rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy ? "Sending…" : "Resend confirmation link"}
                  </button>
                )}
                {error && (
                  <p role="alert" className="mt-2 rounded-lg bg-clay-soft px-3.5 py-2.5 text-sm text-clay">{error}</p>
                )}
              </div>
            )}
          </section>

          <section aria-label="Taste profile" className="rounded-card border border-line bg-card p-5 shadow-card">
            <h2 className="font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">Taste profile</h2>
            <form onSubmit={saveProfile} className="mt-3 grid gap-3" aria-busy={saving}>
              <fieldset disabled={saving} className="grid gap-3 border-0 p-0 disabled:opacity-60">
              <label className="grid gap-1 text-[13px] font-semibold">
                <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">City</span>
                <select
                  value={profile.city}
                  onChange={(e) => setProfile((p) => ({ ...p, city: e.target.value }))}
                  className="w-full cursor-pointer rounded-lg border-[1.5px] border-line bg-paper px-3 py-2 text-[14px] focus:border-accent focus:outline-none"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <div>
                <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Diet</span>
                <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Diet">
                  {DIETS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={profile.diet === d}
                      onClick={() => setProfile((p) => ({ ...p, diet: d }))}
                      className={`cursor-pointer rounded-lg border-[1.5px] px-2 py-2 text-[14px] font-semibold transition-colors ${
                        profile.diet === d
                          ? "border-accent bg-accent-soft text-accent-deep"
                          : "border-line bg-paper hover:border-accent"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Allergens to avoid</span>
                <div className="mt-1 flex flex-wrap gap-2" role="group" aria-label="Allergens">
                  {ALLERGENS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={profile.allergens.includes(a)}
                      onClick={() => toggle(a)}
                      className={`cursor-pointer rounded-full border-[1.5px] px-3.5 py-[7px] text-[13.5px] font-semibold transition-colors ${
                        profile.allergens.includes(a)
                          ? "border-ink bg-ink text-white"
                          : "border-line bg-paper hover:border-accent"
                      }`}
                    >
                      {profile.allergens.includes(a) ? "✓ " : ""}{a}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-[13px] font-semibold">
                  <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Budget (Rs)</span>
                  <input
                    value={profile.budget}
                    onChange={(e) => setProfile((p) => ({ ...p, budget: e.target.value }))}
                    inputMode="numeric"
                    placeholder="No limit"
                    className="w-full rounded-lg border-[1.5px] border-line bg-paper px-3 py-2 text-[14px] focus:border-accent focus:outline-none"
                  />
                </label>
                <label className="grid gap-1 text-[13px] font-semibold">
                  <span className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Address</span>
                  <input
                    value={profile.address}
                    onChange={(e) => setProfile((p) => ({ ...p, address: e.target.value }))}
                    autoComplete="street-address"
                    placeholder="Flat, street, landmark"
                    className="w-full rounded-lg border-[1.5px] border-line bg-paper px-3 py-2 text-[14px] focus:border-accent focus:outline-none"
                  />
                </label>
              </div>
              </fieldset>
              {savedNote && (
                <p role="status" className={`rounded-lg px-3.5 py-2.5 text-sm ${savedError ? "bg-clay-soft text-clay" : "bg-leaf-soft text-leaf"}`}>
                  {savedNote}
                </p>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-[15px] font-bold text-white transition-colors hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving && <SpinnerIcon className="h-4 w-4 animate-spin" />}
                {saving ? "Saving changes…" : "Save taste profile"}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
