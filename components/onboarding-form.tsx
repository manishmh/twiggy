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

export default function OnboardingForm({ initial }: { initial: OnboardingInitial }) {
  const router = useRouter();
  const [city, setCity] = useState(initial.city);
  const [diet, setDiet] = useState(initial.diet);
  const [allergens, setAllergens] = useState<string[]>(initial.allergens);
  const [budget, setBudget] = useState(initial.budget == null ? "" : String(initial.budget));
  const [address, setAddress] = useState(initial.addressLine ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toggle = (a: string) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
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
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not save your taste profile.");
      router.push("/chat");
      router.refresh();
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

  return (
    <main className="onboard-wrap">
      <div className="onboard-card">
        <div className="brand">
          <BrandMark />
          <span className="brand-name">Twiggy <span>Genie</span></span>
        </div>
        <p className="onboard-sub" style={{ marginBottom: 4 }}>Step 2 of 2 · taste profile</p>
        <h1>How do you eat?</h1>
        <p className="onboard-sub">
          This is what Genie cooks from: your city, diet, allergens and budget are
          enforced on every order — and you can change them anytime.
        </p>
        <form onSubmit={submit}>
          <span className="field-label" id="ob-city-label">City</span>
          <div className="pick-grid" role="group" aria-labelledby="ob-city-label">
            {CITIES.map((c) => (
              <button key={c} type="button" className="pick" aria-pressed={city === c} onClick={() => setCity(c)}>
                {c}
              </button>
            ))}
          </div>
          <span className="field-label" id="ob-diet-label">Diet</span>
          <div className="pick-grid four" role="group" aria-labelledby="ob-diet-label">
            {DIETS.map((d) => (
              <button
                key={d.id}
                type="button"
                className="pick"
                aria-pressed={diet === d.id}
                onClick={() => setDiet(d.id)}
                title={d.hint}
              >
                {d.label}
              </button>
            ))}
          </div>
          <span className="field-label" id="ob-allergen-label">Allergens to avoid</span>
          <div className="chip-row" role="group" aria-labelledby="ob-allergen-label">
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
          <p className="onboard-sub" style={{ marginTop: 10 }}>
            Allergies are strict — Genie will never suggest a dish that contains them.
          </p>
          <label className="field-label" htmlFor="ob-budget">Budget per order (optional)</label>
          <div className="input-wrap with-currency">
            <span className="currency" aria-hidden="true">Rs</span>
            <input
              id="ob-budget"
              className="text-input"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              inputMode="numeric"
              placeholder="e.g. 500"
            />
          </div>
          <label className="field-label" htmlFor="ob-address">Delivery address (optional)</label>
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
          {error && <p role="alert" className="form-error">{error}</p>}
          <button type="submit" disabled={busy} className="cta">{busy ? "Saving…" : "Save & meet Genie →"}</button>
        </form>
        <p className="onboard-sub" style={{ marginTop: 18, marginBottom: 0 }}>
          Wrong account? <button type="button" className="linklike" onClick={signOut}>Sign out</button>
        </p>
      </div>
    </main>
  );
}
