"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { BrandMark } from "@/components/site-chrome";

function VerifyForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const linkError = params.get("error");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function resend(e: React.FormEvent) {
    e.preventDefault();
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

  const resendBlock = (
    <form onSubmit={resend}>
      <label htmlFor="ve-email" className="mb-2 block font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">
        Resend the link
      </label>
      <div className="flex gap-2">
        <input
          id="ve-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          required
          className="w-full flex-1 rounded-lg border-[1.5px] border-line bg-paper px-3 py-[11px] text-[15px] text-ink focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || email.trim() === ""}
          className="flex-none cursor-pointer rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? "Sending…" : "Resend"}
        </button>
      </div>
      {sent && (
        <p role="status" className="mt-3 rounded-lg bg-leaf-soft px-3.5 py-2.5 text-sm text-leaf">
          If that address has an account, a fresh link is on its way.
        </p>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg bg-clay-soft px-3.5 py-2.5 text-sm text-clay">{error}</p>}
    </form>
  );

  return (
    <>
      {token ? (
        <>
          <p role="status" className="rounded-lg bg-leaf-soft px-3.5 py-2.5 text-sm text-leaf">
            Email confirmed — welcome to Twiggy.
          </p>
          <Link
            href="/login?from=/onboarding"
            className="mt-4 block rounded-xl bg-accent px-4 py-3.5 text-center text-[16px] font-bold text-white"
          >
            Sign in to continue →
          </Link>
        </>
      ) : linkError ? (
        <>
          <p className="leading-relaxed text-muted">
            This confirmation link is invalid or has expired. Links work once and last one hour.
          </p>
          <div className="mt-4">{resendBlock}</div>
        </>
      ) : (
        <>
          <p className="leading-relaxed text-muted">
            We sent a confirmation link to your inbox. Open it within one hour to activate your
            account, then sign in.
          </p>
          <div className="mt-4">{resendBlock}</div>
        </>
      )}
      <p className="mb-0 mt-[18px] text-muted">
        Wrong address?{" "}
        <Link href="/signup" className="font-semibold text-accent-deep underline underline-offset-2 hover:text-accent">
          Create a new account
        </Link>
      </p>
    </>
  );
}

export default function VerifyEmailForm() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream px-4 py-8">
      <div className="w-full max-w-[620px] rounded-card border border-line bg-card p-6 shadow-card sm:p-9">
        <Link href="/" className="flex items-center gap-3 text-ink" aria-label="Twiggy home">
          <BrandMark className="h-[42px] w-[42px] flex-none" />
          <span className="font-brand text-[22px] font-semibold tracking-[-0.02em]">
            Twiggy <span className="text-accent">Genie</span>
          </span>
        </Link>
        <h1 className="mb-2 mt-3.5 font-brand text-[30px] font-medium leading-[1.15] tracking-[-0.02em]">
          Confirm your email.
        </h1>
        <Suspense>
          <VerifyForm />
        </Suspense>
      </div>
    </main>
  );
}
