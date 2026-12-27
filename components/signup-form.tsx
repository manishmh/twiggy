"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { BrandMark } from "@/components/site-chrome";

export default function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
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
      const r = await authClient.signUp.email({
        email,
        password,
        name: name.trim() || email.trim().toLowerCase(),
        callbackURL: "/verify-email",
      });
      if (r.error) throw new Error(r.error.message ?? "Sign up failed.");
      // Email verification skips auto-sign-in, so there is no session yet:
      // those accounts land on the inbox notice. Everyone else goes to the
      // taste profile, on its own page.
      let dest = "/onboarding";
      try {
        const me = await fetch("/api/auth/get-session");
        const s = await me.json().catch(() => null);
        if (!s) dest = "/verify-email";
      } catch {
        dest = "/verify-email";
      }
      router.push(dest);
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
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              minLength={8}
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
