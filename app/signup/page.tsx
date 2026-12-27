"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { hasCompletedOnboarding, useSessionUser } from "@/lib/use-session";
import { BrandMark } from "@/components/site-chrome";

export default function SignupPage() {
  const router = useRouter();
  const { status, profile } = useSessionUser();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Signed-in users don't belong here: finished profiles go to the app,
  // fresh accounts finish onboarding first.
  useEffect(() => {
    if (status === "signed-in" && profile) {
      router.replace(hasCompletedOnboarding(profile.id) ? "/chat" : "/onboarding");
    }
  }, [status, profile, router]);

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
      const r = await authClient.signUp.email({
        email,
        password,
        name: name.trim() || email.trim().toLowerCase(),
      });
      if (r.error) throw new Error(r.error.message ?? "Sign up failed.");
      // Taste profile comes next, on its own page.
      router.push("/onboarding");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed.");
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
        <h1>Create your account.</h1>
        <p className="onboard-sub">
          One account for Genie, your cart and your orders. After this, you&apos;ll
          set your taste profile — city, diet, allergens and budget.
        </p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="signup-name">Name</label>
          <div className="input-wrap">
            <input
              id="signup-name"
              className="text-input"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="What should Genie call you?"
              required
            />
          </div>
          <label className="field-label" htmlFor="signup-email">Email</label>
          <div className="input-wrap">
            <input
              id="signup-email"
              className="text-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>
          <label className="field-label" htmlFor="signup-password">Password</label>
          <div className="input-wrap">
            <input
              id="signup-password"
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
          {error && <p role="alert" className="form-error">{error}</p>}
          <button type="submit" disabled={busy} className="cta">{busy ? "Creating…" : "Continue →"}</button>
        </form>
        <p className="onboard-sub" style={{ marginTop: 18, marginBottom: 0 }}>
          Have an account? <Link href="/login" className="linklike">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
