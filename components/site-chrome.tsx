"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { clearTastingSession, useSessionUser } from "@/lib/use-session";

/** Twiggy mark, after the Kensho reference: an open circle with a spice dot. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className ?? "tg-mark"} fill="none" aria-hidden="true">
      <path
        d="M24 5.5C13.5 4 5.5 12 5.5 23.5 5.5 35 13.5 43 24 43c8.7 0 16-5.6 18-14"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <circle cx="36.5" cy="13" r="4.2" fill="#E0531F" />
    </svg>
  );
}

const NAV_LINKS = [
  { href: "/#discover", label: "Discover" },
  { href: "/#how", label: "How it works" },
  { href: "/#promise", label: "Our promise" },
];

export function SiteNav() {
  const router = useRouter();
  const { status } = useSessionUser();
  const [open, setOpen] = useState(false);
  const signedIn = status === "signed-in";

  async function signOut() {
    try {
      await authClient.signOut();
    } finally {
      clearTastingSession();
      setOpen(false);
      router.push("/");
      router.refresh();
    }
  }

  return (
    <header className="tg-nav">
      <nav className="tg-nav-inner" aria-label="Primary">
        <Link href={signedIn ? "/chat" : "/"} className="tg-logo" aria-label="Twiggy home">
          <BrandMark />
          <span className="brand-name">Twiggy <span>Genie</span></span>
        </Link>
        <div className="tg-nav-links">
          {NAV_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="tg-nav-link">{l.label}</Link>
          ))}
        </div>
        <div className="tg-nav-cta">
          {status === "loading" ? null : signedIn ? (
            <>
              <button type="button" onClick={signOut} className="tg-btn-ghost">Sign out</button>
              <Link href="/chat" className="tg-btn-dark">Open Genie</Link>
            </>
          ) : (
            <>
              <Link href="/login" className="tg-btn-ghost">Sign in</Link>
              <Link href="/chat" className="tg-btn-dark">Ask Genie</Link>
            </>
          )}
        </div>
        <button
          type="button"
          className="tg-burger"
          aria-expanded={open}
          aria-label="Menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "✕" : "☰"}
        </button>
      </nav>
      {open && (
        <div className="tg-mobile-menu">
          {NAV_LINKS.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>
          ))}
          {signedIn ? (
            <>
              <Link href="/chat" onClick={() => setOpen(false)} className="tg-btn-dark">Open Genie</Link>
              <button type="button" onClick={signOut} className="tg-mobile-signout">Sign out</button>
            </>
          ) : (
            <>
              <Link href="/chat" onClick={() => setOpen(false)} className="tg-btn-dark">Ask Genie</Link>
              <Link href="/login" onClick={() => setOpen(false)}>Sign in</Link>
              <Link href="/signup" onClick={() => setOpen(false)}>Create account</Link>
            </>
          )}
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  const { status } = useSessionUser();
  const signedIn = status === "signed-in";

  return (
    <footer className="tg-footer">
      <div className="tg-footer-inner">
        <div>
          <div className="tg-logo">
            <BrandMark />
            <span className="brand-name">Twiggy <span>Genie</span></span>
          </div>
          <p className="tg-footer-blurb">
            Dinner, decided by chatting. Real restaurants across six Indian cities,
            ordered through one calm Genie that learns what you love.
          </p>
        </div>
        <div>
          <p className="tg-footer-title">Explore</p>
          <ul>
            <li><Link href="/#discover">Discover restaurants</Link></li>
            <li><Link href="/chat">Order with Genie</Link></li>
            {!signedIn && <li><Link href="/tasting">Quick tasting session</Link></li>}
          </ul>
        </div>
        <div>
          <p className="tg-footer-title">Your space</p>
          <ul>
            <li><Link href="/chat">Your Genie</Link></li>
            {signedIn ? (
              <li><Link href="/onboarding">Taste profile</Link></li>
            ) : (
              <>
                <li><Link href="/signup">Create account</Link></li>
                <li><Link href="/login">Sign in</Link></li>
              </>
            )}
          </ul>
        </div>
        <div>
          <p className="tg-footer-title">The promise</p>
          <ul className="tg-footer-plain">
            <li>Diet and allergen rules, enforced server-side</li>
            <li>Explicit confirmation before every order</li>
            <li>City-centre ETA estimates, always labelled</li>
            <li>Your taste profile stays yours</li>
          </ul>
        </div>
      </div>
      <div className="tg-footer-base">
        <span>© {new Date().getFullYear()} Twiggy Genie</span>
        <span className="tg-footer-tagline">See what to eat, before you decide.</span>
      </div>
    </footer>
  );
}
