"use client";

import Link from "next/link";
import { useState } from "react";
import { BrandMark } from "@/components/site-chrome";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, redirectTo: "/reset-password" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message ?? "Could not send the reset email.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the reset email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="onboard-wrap">
      <div className="onboard-card">
        <Link href="/" className="brand" aria-label="Twiggy home">
          <BrandMark />
          <span className="brand-name">Twiggy <span>Genie</span></span>
        </Link>
        <h1>Reset your password.</h1>
        {sent ? (
          <>
            <p className="onboard-sub">
              If an account exists for <b>{email}</b>, a reset link is on its way.
              It expires in one hour and works only once.
            </p>
            <p className="onboard-sub" style={{ marginBottom: 0 }}>
              <Link href="/login" className="linklike">Back to sign in</Link>
            </p>
          </>
        ) : (
          <>
            <p className="onboard-sub">
              Enter your account email and we&apos;ll send you a one-time reset link.
            </p>
            <form onSubmit={submit}>
              <label className="field-label" htmlFor="fp-email">Email</label>
              <div className="input-wrap">
                <input
                  id="fp-email"
                  className="text-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>
              {error && <p role="alert" className="form-error">{error}</p>}
              <button type="submit" disabled={busy} className="cta">
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </form>
            <p className="onboard-sub" style={{ marginTop: 18, marginBottom: 0 }}>
              Remembered it? <Link href="/login" className="linklike">Sign in</Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
