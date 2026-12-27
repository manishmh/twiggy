"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandMark } from "@/components/site-chrome";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  { id: "veg", label: "Veg", hint: "No meat, fish or egg" },
  { id: "jain", label: "Jain", hint: "Jain-friendly only" },
  { id: "eggetarian", label: "Eggetarian", hint: "Veg plus egg" },
  { id: "nonveg", label: "Non-veg", hint: "Everything" },
];
const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];

export default function TastingForm() {
  const router = useRouter();
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toggle = (a: string) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  async function start(e: React.FormEvent) {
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
      // Delivery needs a street address: without one, preview and checkout
      // will stop you at ADDRESS_REQUIRED until it is added.
      if (address.trim() !== "") body.addressLine = address.trim();
      const res = await fetch("/api/eval/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not start a session.");
      localStorage.setItem("twiggy_session", JSON.stringify({ token: data.token, city, diet, kind: "eval" }));
      router.push("/chat");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start a session.");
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
        <h1>Taste first, sign up later.</h1>
        <p className="onboard-sub">No account needed. Your picks apply to this tasting session only — nothing is saved.</p>
        <form onSubmit={start}>
          <span className="field-label" id="taste-city-label">City</span>
          <div className="pick-grid" role="group" aria-labelledby="taste-city-label">
            {CITIES.map((c) => (
              <button key={c} type="button" className="pick" aria-pressed={city === c} onClick={() => setCity(c)}>
                {c}
              </button>
            ))}
          </div>
          <span className="field-label" id="taste-diet-label">Diet</span>
          <div className="pick-grid four" role="group" aria-labelledby="taste-diet-label">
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
          <span className="field-label" id="taste-allergen-label">Allergens to avoid</span>
          <div className="chip-row" role="group" aria-labelledby="taste-allergen-label">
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
          <label className="field-label" htmlFor="taste-budget">Budget (optional)</label>
          <div className="input-wrap with-currency">
            <span className="currency" aria-hidden="true">Rs</span>
            <input
              id="taste-budget"
              className="text-input"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              inputMode="numeric"
              placeholder="e.g. 500 per order"
            />
          </div>
          <label className="field-label" htmlFor="taste-address">Delivery address (needed to order)</label>
          <div className="input-wrap">
            <input
              id="taste-address"
              className="text-input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              autoComplete="street-address"
              placeholder="Flat, street, landmark"
            />
          </div>
          {error && <p role="alert" className="form-error">{error}</p>}
          <button type="submit" disabled={busy} className="cta">{busy ? "Starting your session…" : "Start tasting"}</button>
        </form>
        <p className="onboard-sub" style={{ marginTop: 18, marginBottom: 0 }}>
          Like it? <Link href="/signup" className="linklike">Create an account to keep your profile</Link>
        </p>
      </div>
    </main>
  );
}
