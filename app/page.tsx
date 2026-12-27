"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandMark, SiteFooter, SiteNav } from "@/components/site-chrome";

const ROTATE = ["order", "crave", "savour", "repeat"];

const CUISINES = [
  "Biryani", "Masala dosa", "Paneer tikka", "Chole bhature",
  "Filter coffee", "Vada pav", "Rogan josh", "Dhokla",
  "Appam", "Kolkata rolls", "Thali", "Hyderabadi haleem",
];

const CARDS = [
  {
    n: "01",
    label: "Discover",
    title: "Restaurants & menus",
    body: "Search 120 real restaurants by city, cuisine, rating and delivery ETA — then read full menus with prices, spice levels and ratings.",
    href: "/signup",
    cta: "Start discovering",
  },
  {
    n: "02",
    label: "Genie chat",
    title: "Order in plain words",
    body: "Tell Genie what you want. Multi-turn edits like “make it two”, one clarifying question when it matters, and a live cart on the side.",
    href: "/chat",
    cta: "Open Genie",
  },
  {
    n: "03",
    label: "Track",
    title: "Status & cancellation",
    body: "Follow every order from PLACED to DELIVERED, with a clearly stated cancellation window and honest ETAs from kitchen to doorstep.",
    href: "/chat",
    cta: "Track an order",
  },
];

const STEPS = [
  ["You ask", "“Veg dinner under Rs 350 near me.” Plain words — no filters to learn, no menu codes."],
  ["Guardrails check", "Diet, allergens, budget and open-now rules are enforced in server code — even for direct API calls, never just in the chat."],
  ["You confirm", "A preview shows the total and ETA. Your explicit confirm places the order — above Rs 2,000, Genie asks once more."],
];

export default function Landing() {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [q, setQ] = useState("");

  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % ROTATE.length), 2200);
    return () => clearInterval(t);
  }, []);

  return (
    <>
      <SiteNav />
      <main className="tg-landing">
        <section className="tg-hero">
          <BrandMark className="tg-hero-mark" />
          <p className="tg-eyebrow"><span className="tg-pill">Twiggy Genie</span> · food ordering by chat</p>
          <h1 className="tg-h1">
            See what to{" "}
            <span className="tg-rotate" aria-live="off">
              <span key={ROTATE[i]} className="tg-rotate-word">{ROTATE[i]}</span>
            </span>
            <br />
            before you decide.
          </h1>
          <p className="tg-sub">
            Genie searches real restaurants across Bengaluru, Mumbai, Delhi,
            Hyderabad, Chennai and Pune — respecting your diet, allergens and
            budget, and ordering only when you say so.
          </p>
          <form
            className="tg-ask"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(q.trim() ? `/signup?craving=${encodeURIComponent(q.trim())}` : "/signup");
            }}
          >
            <span className="tg-ask-icon" aria-hidden="true">✦</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Veg biryani under Rs 300 · Jain lunch · late-night cravings"
              aria-label="What are you hungry for?"
            />
            <button type="submit">Ask →</button>
          </form>
          <p className="tg-hero-alt">
            No account? <Link href="/tasting">Start a quick tasting session →</Link>
          </p>
          <dl className="tg-stats">
            {[["6 cities", "Bengaluru to Pune"], ["Diet-aware", "veg · jain · eggetarian"], ["Explicit confirm", "no surprise orders"]].map(([v, k]) => (
              <div key={k}>
                <dt>{v}</dt>
                <dd>{k}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="tg-strip" aria-hidden="true">
          <div className="tg-marquee">
            {[...CUISINES, ...CUISINES].map((c, idx) => (
              <span key={idx} className="tg-marquee-item">{c} <span className="tg-star" aria-hidden="true">✦</span></span>
            ))}
          </div>
        </div>

        <section id="discover" className="tg-section">
          <p className="tg-kicker">Three appetites, one Genie</p>
          <h2 className="tg-h2">One question, the right next step.</h2>
          <div className="tg-cards">
            {CARDS.map((c) => (
              <Link key={c.n} href={c.href} className="tg-card">
                <div className="tg-card-top">
                  <span className="tg-card-label">{c.label}</span>
                  <span className="tg-card-n">{c.n}</span>
                </div>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
                <span className="tg-card-cta">{c.cta} →</span>
              </Link>
            ))}
          </div>
        </section>

        <section id="how" className="tg-how">
          <div className="tg-how-inner">
            <p className="tg-kicker tg-kicker-light">How it works</p>
            <h2 className="tg-h2 tg-h2-light">A calm Genie with strict guardrails.</h2>
            <div className="tg-steps">
              {STEPS.map(([t, b], idx) => (
                <div key={t} className="tg-step">
                  <span className="tg-step-n">0{idx + 1}</span>
                  <h3>{t}</h3>
                  <p>{b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="promise" className="tg-section tg-promise">
          <div>
            <p className="tg-kicker">The promise</p>
            <h2 className="tg-h2">A preview you can trust.</h2>
            <p className="tg-sub tg-sub-left">
              Before anything is ordered, Genie shows exactly what you get —
              dishes, total, ETA and every check it ran. Nothing is ordered
              twice, and a changed cart always needs a fresh preview.
            </p>
            <ul className="tg-checks">
              {["allergen screen", "diet match", "budget fit", "open-now check"].map((s, idx) => (
                <li key={s}><span className="tg-check-n">{idx + 1}</span> {s}</li>
              ))}
            </ul>
            <Link href="/signup" className="tg-card-cta">Try an order →</Link>
          </div>
          <div className="tg-preview-mock" aria-label="Example order preview">
            <div className="tg-preview-head">
              <span className="tg-preview-rest">example preview · andhra spice house</span>
              <span className="tg-preview-tag">preview</span>
            </div>
            <ul>
              {[["Paneer butter masala", "× 2", "Rs 560"], ["Jeera rice", "× 1", "Rs 180"], ["Filter coffee", "× 2", "Rs 120"]].map(([n, qv, p]) => (
                <li key={n}>
                  <span>{n} <span className="tg-qty">{qv}</span></span>
                  <span className="tg-price">{p}</span>
                </li>
              ))}
            </ul>
            <div className="tg-preview-total"><span>Total</span><span>Rs 860</span></div>
            <p className="tg-preview-meta">ETA ~38 min · veg ✓ · budget ✓ · open now ✓</p>
            <span className="tg-btn-accent">Confirm · pay Rs 860</span>
          </div>
        </section>

        <section className="tg-final">
          <h2 className="tg-h2 tg-h2-light">Tell Twiggy what you&apos;re hungry for.</h2>
          <Link href="/signup" className="tg-final-btn">✦ Start ordering</Link>
          <p><Link href="/login">Already have an account? Sign in →</Link></p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
