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
  const [allergens, setAllergens] = useState<string[]>(
    initial.allergens.filter((a) => ALLERGENS.includes(a.toLowerCase())),
  );
  const [customs, setCustoms] = useState<string[]>(
    initial.allergens.filter((a) => !ALLERGENS.includes(a.toLowerCase())),
  );
  const [customInput, setCustomInput] = useState("");
  const [budget, setBudget] = useState(initial.budget == null ? "" : String(initial.budget));
  const [address, setAddress] = useState(initial.addressLine ?? "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const last = step === STEPS.length - 1;

  function go(n: number) {
    setError("");
    setStep(Math.min(STEPS.length - 1, Math.max(0, step + n)));
  }

  function pickCity(c: string) {
    setCity(c);
    setError("");
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  function pickDiet(id: string) {
    setDiet(id);
    setError("");
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  const toggle = (a: string) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  function addCustom() {
    const v = customInput.trim().toLowerCase();
    if (!v) return;
    if (ALLERGENS.includes(v) && !allergens.includes(v)) setAllergens((p) => [...p, v]);
    else if (!ALLERGENS.includes(v) && ![...allergens, ...customs].includes(v)) setCustoms((p) => [...p, v]);
    setCustomInput("");
  }

  const dietLabel = DIETS.find((d) => d.id === diet)?.label ?? "—";

  async function finish() {
    setBusy(true);
    setError("");
    try {
      const all = [...allergens, ...customs];
      const body: Record<string, unknown> = { city, diet, allergens: all };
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
      <main className="flex min-h-screen items-center justify-center bg-cream px-4 py-8">
        <div className="w-full max-w-[620px] rounded-card border border-line bg-card p-6 text-center shadow-card sm:p-9">
          <BrandMark className="mx-auto h-14 w-14 text-accent" />
          <h1 className="mt-3 font-brand text-[30px] font-medium leading-[1.15] tracking-[-0.02em]">
            You&apos;re all set.
          </h1>
          <p className="mt-2 text-muted">Your taste profile is saved. Genie is ready when you are.</p>
          <Link
            href="/chat"
            className="mt-6 block rounded-xl bg-accent px-4 py-3.5 text-center text-[16px] font-bold text-white"
          >
            Meet Genie →
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-cream px-4 py-8">
      <div className="w-full max-w-[620px] rounded-card border border-line bg-card p-6 shadow-card sm:p-9">
        <div className="flex items-center gap-3">
          <BrandMark className="h-[42px] w-[42px] flex-none text-ink" />
          <span className="font-brand text-[22px] font-semibold tracking-[-0.02em]">
            Twiggy <span className="text-accent">Genie</span>
          </span>
        </div>

        <ol className="mb-2.5 mt-6 flex list-none gap-1 p-0" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li
              key={s.id}
              aria-current={i === step ? "step" : undefined}
              className={`flex min-w-0 flex-1 items-center gap-1.5 ${i < step ? "text-leaf" : i === step ? "text-ink" : "text-faint"}`}
            >
              <span
                className={`flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full border-[1.5px] text-[11.5px] font-extrabold ${
                  i < step
                    ? "border-leaf bg-leaf-soft text-leaf"
                    : i === step
                      ? "border-accent bg-accent-soft text-accent-deep"
                      : "border-line bg-paper text-faint"
                }`}
              >
                {i < step ? "✓" : i + 1}
              </span>
              <span className="truncate font-code text-[10.5px] font-bold uppercase tracking-[0.06em]">
                {s.name}
              </span>
            </li>
          ))}
        </ol>
        <div className="h-[5px] overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>
        <p className="mt-2 font-code text-xs text-muted">Step {step + 1} of {STEPS.length} · about a minute</p>

        <div key={STEPS[step].id} className="motion-safe:animate-ob-in">
          <h1 className="mb-2 mt-3.5 font-brand text-[30px] font-medium leading-[1.15] tracking-[-0.02em]">
            {STEPS[step].title}
          </h1>
          <p className="mb-[22px] leading-relaxed text-muted">{STEPS[step].sub}</p>

          {step === 0 && (
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="City">
              {CITIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={city === c}
                  onClick={() => pickCity(c)}
                  className={`cursor-pointer rounded-lg border-[1.5px] px-2 py-2.5 text-[14.5px] font-semibold transition-colors ${
                    city === c
                      ? "border-accent bg-accent-soft text-accent-deep"
                      : "border-line bg-paper text-ink hover:border-accent"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Diet">
              {DIETS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={diet === d.id}
                  onClick={() => pickDiet(d.id)}
                  title={d.hint}
                  className={`grid cursor-pointer gap-1 rounded-xl border-[1.5px] p-4 text-left transition-colors ${
                    diet === d.id
                      ? "border-accent bg-accent-soft"
                      : "border-line bg-paper hover:border-accent"
                  }`}
                >
                  <span className={`text-base font-bold ${diet === d.id ? "text-accent-deep" : "text-ink"}`}>
                    {d.label}
                  </span>
                  <span className="text-[13px] leading-snug text-muted">{d.hint}</span>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Allergens to avoid">
                {ALLERGENS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={allergens.includes(a)}
                    onClick={() => toggle(a)}
                    className={`cursor-pointer rounded-full border-[1.5px] px-3.5 py-[7px] text-[13.5px] font-semibold transition-colors ${
                      allergens.includes(a)
                        ? "border-ink bg-ink text-white"
                        : "border-line bg-paper text-ink hover:border-accent"
                    }`}
                  >
                    {allergens.includes(a) ? "✓ " : ""}{a}
                  </button>
                ))}
                {customs.map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-ink py-[7px] pl-3.5 pr-2.5 text-[13.5px] font-semibold text-white"
                  >
                    {c}
                    <button
                      type="button"
                      aria-label={`Remove ${c}`}
                      onClick={() => setCustoms((p) => p.filter((x) => x !== c))}
                      className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[13px] leading-none hover:bg-white/20"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <label htmlFor="ob-custom" className="mb-2 mt-5 block font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">
                Something else?
              </label>
              <div className="flex gap-2">
                <input
                  id="ob-custom"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
                  placeholder="e.g. mustard, sesame"
                  className="w-full flex-1 rounded-lg border-[1.5px] border-line bg-paper px-3 py-[11px] text-[15px] text-ink focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustom}
                  disabled={customInput.trim() === ""}
                  className="flex-none cursor-pointer rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Add
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <label htmlFor="ob-budget" className="mb-2 block font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">
                Budget per order
              </label>
              <div className="relative">
                <span className="absolute left-[13px] top-1/2 -translate-y-1/2 font-bold text-faint" aria-hidden="true">
                  Rs
                </span>
                <input
                  id="ob-budget"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  inputMode="numeric"
                  placeholder="e.g. 500 — leave blank for none"
                  className="w-full rounded-lg border-[1.5px] border-line bg-paper py-[11px] pl-11 pr-3 text-[15px] text-ink focus:border-accent focus:outline-none"
                />
              </div>
              <label htmlFor="ob-address" className="mb-2 mt-[18px] block font-code text-[13px] font-bold uppercase tracking-[0.06em] text-muted">
                Delivery address
              </label>
              <input
                id="ob-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                autoComplete="street-address"
                placeholder="Flat, street, landmark"
                className="w-full rounded-lg border-[1.5px] border-line bg-paper px-3 py-[11px] text-[15px] text-ink focus:border-accent focus:outline-none"
              />
            </>
          )}

          {step === 4 && (
            <ul className="m-0 grid list-none gap-2 p-0">
              {[
                ["City", city || "—", 0],
                ["Diet", dietLabel, 1],
                ["Avoids", [...allergens, ...customs].length > 0 ? [...allergens, ...customs].join(", ") : "nothing", 2],
                ["Budget", budget.trim() !== "" ? `Rs ${budget.trim()}` : "no limit", 3],
                ["Address", address.trim() !== "" ? address.trim() : "not set", 3],
              ].map(([label, value, back]) => (
                <li
                  key={label as string}
                  className="flex items-baseline gap-2.5 rounded-xl border border-line bg-white p-3 text-sm"
                >
                  <span className="w-16 flex-none font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
                    {label}
                  </span>
                  <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{value}</span>
                  <button
                    type="button"
                    onClick={() => go((back as number) - step)}
                    className="cursor-pointer bg-transparent p-0 font-semibold text-accent-deep underline underline-offset-2 hover:text-accent"
                  >
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-3.5 rounded-lg bg-clay-soft px-3.5 py-2.5 text-sm text-clay">
            {error}{" "}
            {!signedIn && (
              <Link href="/login?from=/onboarding" className="ml-1.5 font-semibold underline underline-offset-2">
                Sign in →
              </Link>
            )}
          </p>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={step === 0}
            className="cursor-pointer bg-transparent p-0 text-sm font-semibold text-muted underline underline-offset-2 hover:text-ink disabled:opacity-0"
            style={{ visibility: step === 0 ? "hidden" : "visible" }}
          >
            ← Back
          </button>
          {!last ? (
            <button
              type="button"
              onClick={() => go(1)}
              disabled={(step === 0 && city === "") || (step === 1 && diet === "")}
              className="cursor-pointer rounded-full bg-ink px-7 py-3.5 text-[14.5px] font-bold text-white transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continue →
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              disabled={busy || city === "" || diet === ""}
              className="cursor-pointer rounded-full bg-accent px-7 py-3.5 text-[14.5px] font-bold text-white transition-colors hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save & meet Genie →"}
            </button>
          )}
        </div>

        <p className="mb-0 mt-[18px] text-muted">
          {signedIn ? (
            <>Wrong account?{" "}
              <button
                type="button"
                onClick={signOut}
                className="cursor-pointer bg-transparent p-0 font-semibold text-accent-deep underline underline-offset-2 hover:text-accent"
              >
                Sign out
              </button>
            </>
          ) : (
            <>Have an account?{" "}
              <Link href="/login?from=/onboarding" className="font-semibold text-accent-deep underline underline-offset-2 hover:text-accent">
                Sign in
              </Link>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
