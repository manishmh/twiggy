"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { BrandMark } from "@/components/site-chrome";

export default function SettingsForm() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<{ city: string; diet: string } | null>(null);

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
        if (p?.profile) setProfile({ city: p.profile.city, diet: p.profile.diet });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function resend(e: React.FormEvent) {
    e.preventDefault();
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
    <main className="flex min-h-screen items-center justify-center bg-cream px-4 py-8">
      <div className="w-full max-w-[620px] rounded-card border border-line bg-card p-6 shadow-card sm:p-9">
        <Link href="/chat" className="flex items-center gap-3 text-ink" aria-label="Back to Genie">
          <BrandMark className="h-[42px] w-[42px] flex-none" />
          <span className="font-brand text-[22px] font-semibold tracking-[-0.02em]">
            Twiggy <span className="text-accent">Genie</span>
          </span>
        </Link>
        <h1 className="mb-2 mt-3.5 font-brand text-[30px] font-medium leading-[1.15] tracking-[-0.02em]">
          Settings.
        </h1>
        <p className="mb-[22px] leading-relaxed text-muted">
          Your account and taste profile live here.
        </p>

        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : (
          <>
            <h2 className="mb-2 font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">
              Email
            </h2>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3.5">
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{email}</span>
              {verified ? (
                <span className="flex-none rounded-full bg-leaf-soft px-3 py-1 text-xs font-bold text-leaf">
                  ✓ confirmed
                </span>
              ) : (
                <span className="flex-none rounded-full bg-gold-soft px-3 py-1 text-xs font-bold text-gold">
                  not confirmed
                </span>
              )}
            </div>
            {!verified && (
              <form onSubmit={resend} className="mt-3">
                <p className="mb-2 text-sm leading-relaxed text-muted">
                  Confirming unlocks nothing extra today — it just proves the address is yours.
                </p>
                {sent ? (
                  <p role="status" className="rounded-lg bg-leaf-soft px-3.5 py-2.5 text-sm text-leaf">
                    A fresh link is on its way — check your inbox.
                  </p>
                ) : (
                  <button
                    type="submit"
                    disabled={busy}
                    className="cursor-pointer rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy ? "Sending…" : "Resend confirmation link"}
                  </button>
                )}
                {error && (
                  <p role="alert" className="mt-3 rounded-lg bg-clay-soft px-3.5 py-2.5 text-sm text-clay">
                    {error}
                  </p>
                )}
              </form>
            )}

            <h2 className="mb-2 mt-6 font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">
              Taste profile
            </h2>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3.5">
              <span className="text-[15px]">
                {profile ? (
                  <>Twiggy cooks for <b>{profile.city}</b> · <b>{profile.diet}</b></>
                ) : (
                  "Not set yet."
                )}
              </span>
              <Link
                href="/chat"
                className="flex-none text-sm font-semibold text-accent-deep underline underline-offset-2 hover:text-accent"
              >
                Edit in Genie →
              </Link>
            </div>

            <div className="mt-6 flex items-center justify-between">
              <Link href="/chat" className="text-sm font-semibold text-muted underline underline-offset-2 hover:text-ink">
                ← Back to Genie
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="cursor-pointer rounded-full border-[1.5px] border-line bg-paper px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-clay hover:text-clay"
              >
                Sign out
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
