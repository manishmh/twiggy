"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { BrandMark } from "@/components/site-chrome";

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const linkError = params.get("error");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  if (linkError || !token) {
    return (
      <>
        <p className="onboard-sub">
          This reset link is invalid or has expired. Links work only once and last one hour.
        </p>
        <p className="onboard-sub" style={{ marginBottom: 0 }}>
          <Link href="/forgot-password" className="linklike">Request a fresh link →</Link>
        </p>
      </>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (password !== confirm) throw new Error("The two passwords don't match.");
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ newPassword: password, token }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message ?? "Could not reset your password.");
      setDone(true);
      setTimeout(() => router.push("/login"), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset your password.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="status-ok">
        Password updated — taking you to sign in…
      </p>
    );
  }

  return (
    <form onSubmit={submit}>
      <label className="field-label" htmlFor="rp-password">New password</label>
      <div className="input-wrap">
        <input
          id="rp-password"
          className="text-input"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
          required
          minLength={8}
        />
      </div>
      <label className="field-label" htmlFor="rp-confirm">Confirm new password</label>
      <div className="input-wrap">
        <input
          id="rp-confirm"
          className="text-input"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Repeat it exactly"
          required
          minLength={8}
        />
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="submit" disabled={busy} className="cta">
        {busy ? "Updating…" : "Set new password"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="onboard-wrap">
      <div className="onboard-card">
        <Link href="/" className="brand" aria-label="Twiggy home">
          <BrandMark />
          <span className="brand-name">Twiggy <span>Genie</span></span>
        </Link>
        <h1>Choose a new password.</h1>
        <Suspense>
          <ResetForm />
        </Suspense>
      </div>
    </main>
  );
}
