"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { BrandMark } from "@/components/site-chrome";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  { id: "veg", label: "Veg", hint: "No meat, fish or egg" },
  { id: "jain", label: "Jain", hint: "Jain-friendly only" },
  { id: "eggetarian", label: "Eggetarian", hint: "Veg plus egg" },
  { id: "nonveg", label: "Non-veg", hint: "Everything" },
];
const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];

export interface OnboardingInitial {
  city: string;
  diet: string;
  allergens: string[];
  budget: number | null;
  addressLine: string | null;
}

const STEPS = [
  { id: "city", name: "City", title: "Where are you?", sub: "Genie only shows restaurants that can actually reach you." },
  { id: "diet", name: "Diet", title: "How do you eat?", sub: "Pick the one that fits best — this filters every menu." },
  { id: "allergens", name: "Allergens", title: "Anything to avoid?", sub: "Strict rule: Genie will never suggest a dish that contains these." },
  { id: "details", name: "Details", title: "Budget & address?", sub: "Both optional — you can add them later, anytime." },
  { id: "review", name: "Review", title: "Looks good?", sub: "One last look. You can change any of this later." },
] as const;

export default function OnboardingForm({
  initial,
  signedIn,
}: {
  initial: OnboardingInitial;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [city, setCity] = useState(initial.city);
  const [diet, setDiet] = useState(initial.diet);
  const [allergens, setAllergens] = useState<string[]>(initial.allergens);
  const [budget, setBudget] = useState(initial.budget == null ? "" : String(initial.budget));
  const [address, setAddress] = useState(initial.addressLine ?? "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const last = step === STEPS.length - 1;
  const valid = step !== 0 || city !== "";
  const validDiet = step !== 1 || diet !== "";

  function go(n: number) {
    setError("");
    setStep(Math.min(STEPS.length - 1, Math.max(0, step + n)));
  }

  const toggle = (a: string) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  const dietLabel = DIETS.find((d) => d.id === diet)?.label ?? "—";

  async function finish() {
    setBusy(true);
    setError("");
    try {
      const body: Record<string, unknown> = { city, diet, allergens };
      if (budget.trim() !== "") {
        const n = Number(budget);
        if (!Number.isFinite(n) || n <= 0) throw new Error("Budget must be a positive number.");
        body.budget = n;
      }
      if (address.trim() !== "") body.addressLine = address.trim();
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401 || res.status === 403) {
        throw new Error("Please sign in to save your taste profile — your picks stay right here.");
      }
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not save your taste profile.");
      setDone(true);
      setTimeout(() => {
        router.push("/chat");
        router.refresh();
      }, 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your taste profile.");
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

  if (done) {
    return (
      <main className="onboard-wrap">
        <div className="onboard-card ob-success">
          <BrandMark />
          <h1>You&apos;re all set.</h1>
          <p className="onboard-sub">Your taste profile is saved. Genie is ready when you are.</p>
          <Link href="/chat" className="cta" style={{ textDecoration: "none", textAlign: "center" }}>
            Meet Genie →
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="onboard-wrap">
      <div className="onboard-card">
        <div className="brand">
          <BrandMark />
          <span className="brand-name">Twiggy <span>Genie</span></span>
        </div>

        <ol className="ob-steps" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={i === step ? "step" : undefined} className={i < step ? "done" : i === step ? "now" : ""}>
              <span className="ob-dot">{i < step ? "✓" : i + 1}</span>
              <span className="ob-step-name">{s.name}</span>
            </li>
          ))}
        </ol>
        <div className="ob-bar" aria-hidden="true">
          <div className="ob-fill" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>
        <p className="ob-count">Step {step + 1} of {STEPS.length} · about a minute</p>

        <div key={STEPS[step].id} className="ob-slide">
          <h1>{STEPS[step].title}</h1>
          <p className="onboard-sub">{STEPS[step].sub}</p>

          {step === 0 && (
            <div className="pick-grid" role="group" aria-label="City">
              {CITIES.map((c) => (
                <button key={c} type="button" className="pick" aria-pressed={city === c} onClick={() => setCity(c)}>
                  {c}
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="ob-diet-grid" role="group" aria-label="Diet">
              {DIETS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="ob-diet-card"
                  aria-pressed={diet === d.id}
                  onClick={() => setDiet(d.id)}
                >
                  <span className="ob-diet-label">{d.label}</span>
                  <span className="ob-diet-hint">{d.hint}</span>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="chip-row" role="group" aria-label="Allergens to avoid">
              {ALLERGENS.map((a) => (
                <button
                  key={a}
                  type="button"
                  className="chip"
                  aria-pressed={allergens.includes(a)}
                  onClick={() => toggle(a)}
                >
                  {allergens.includes(a) ? "✓ " : ""}{a}
                </button>
              ))}
            </div>
          )}

          {step === 3 && (
            <>
              <label className="field-label" htmlFor="ob-budget">Budget per order</label>
              <div className="input-wrap with-currency">
                <span className="currency" aria-hidden="true">Rs</span>
                <input
                  id="ob-budget"
                  className="text-input"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  inputMode="numeric"
                  placeholder="e.g. 500 — leave blank for none"
                />
              </div>
              <label className="field-label" htmlFor="ob-address">Delivery address</label>
              <div className="input-wrap">
                <input
                  id="ob-address"
                  className="text-input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  autoComplete="street-address"
                  placeholder="Flat, street, landmark"
                />
              </div>
            </>
          )}

          {step === 4 && (
            <ul className="ob-review">
              {[
                ["City", city || "—", 0],
                ["Diet", dietLabel, 1],
                ["Avoids", allergens.length > 0 ? allergens.join(", ") : "nothing", 2],
                ["Budget", budget.trim() !== "" ? `Rs ${budget.trim()}` : "no limit", 3],
                ["Address", address.trim() !== "" ? address.trim() : "not set", 3],
              ].map(([label, value, back]) => (
                <li key={label as string}>
                  <span className="ob-review-label">{label}</span>
                  <span className="ob-review-value">{value}</span>
                  <button type="button" className="linklike" onClick={() => go((back as number) - step)}>
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && (
          <p role="alert" className="form-error">
            {error}{" "}
            {!signedIn && (
              <Link href="/login?from=/onboarding" className="linklike">Sign in →</Link>
            )}
          </p>
        )}

        <div className="ob-nav">
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={step === 0}
            className="linklike"
            style={{ visibility: step === 0 ? "hidden" : "visible" }}
          >
            ← Back
          </button>
          {!last ? (
            <button
              type="button"
              onClick={() => go(1)}
              disabled={(step === 0 && !valid) || (step === 1 && !validDiet)}
              className="ob-continue"
            >
              Continue →
            </button>
          ) : (
            <button type="button" onClick={finish} disabled={busy} className="ob-continue ob-save">
              {busy ? "Saving…" : "Save & meet Genie →"}
            </button>
          )}
        </div>

        <p className="onboard-sub" style={{ marginTop: 18, marginBottom: 0 }}>
          {signedIn ? (
            <>Wrong account? <button type="button" className="linklike" onClick={signOut}>Sign out</button></>
          ) : (
            <>Have an account? <Link href="/login?from=/onboarding" className="linklike">Sign in</Link></>
          )}
        </p>
      </div>
    </main>
  );
}
