"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { BrandMark } from "@/components/site-chrome";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const from = params.get("from") || "/chat";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await authClient.signIn.email({ email, password });
      if (r.error) throw new Error(r.error.message ?? "Sign in failed.");
      // Route on the fresh server-side profile: finished accounts go to the
      // app, fresh ones finish onboarding first.
      let dest = from;
      try {
        const me = await fetch("/api/profile");
        if (me.ok) {
          const data = await me.json();
          if (!data?.profile?.onboarded) dest = "/onboarding";
        }
      } catch {
        /* fall through to the default destination */
      }
      router.push(dest);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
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
        <h1>Welcome back.</h1>
        <p className="onboard-sub">Sign in to pick up where you left off — your cart, orders and taste profile are waiting.</p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="login-email">Email</label>
          <div className="input-wrap">
            <input
              id="login-email"
              className="text-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>
          <label className="field-label" htmlFor="login-password">Password</label>
          <div className="input-wrap">
            <input
              id="login-password"
              className="text-input"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              required
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((v) => !v)}
              className="pw-toggle"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {error && (
            <p role="alert" className="form-error">
              {error}{" "}
              {/verif/i.test(error) && (
                <Link href="/verify-email" className="linklike">Confirm your email →</Link>
              )}
            </p>
          )}
          <button type="submit" disabled={busy} className="cta">{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="onboard-sub" style={{ marginTop: 18, marginBottom: 0 }}>
          <Link href="/forgot-password" className="linklike">Forgot your password?</Link>
        </p>
        <p className="onboard-sub" style={{ marginTop: 10, marginBottom: 0 }}>
          New to Twiggy? <Link href="/signup" className="linklike">Create your account</Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginFormSuspense() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
