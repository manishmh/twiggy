"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { hasCompletedOnboarding, useSessionUser } from "@/lib/use-session";
import { BrandMark } from "@/components/site-chrome";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const from = params.get("from") || "/chat";
  const { status, profile } = useSessionUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Signed-in users don't belong here: finished profiles go to the app,
  // fresh accounts finish onboarding first.
  useEffect(() => {
    if (status === "signed-in" && profile) {
      router.replace(hasCompletedOnboarding(profile.id) ? from : "/onboarding");
    }
  }, [status, profile, from, router]);

  if (status !== "signed-out") {
    return (
      <main className="onboard-wrap">
        <p className="onboard-sub">Finding your seat…</p>
      </main>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await authClient.signIn.email({ email, password });
      if (r.error) throw new Error(r.error.message ?? "Sign in failed.");
      router.push(from);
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
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              required
            />
          </div>
          {error && <p role="alert" className="form-error">{error}</p>}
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

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
