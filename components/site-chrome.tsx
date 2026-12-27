"use client";

import Link from "next/link";
import { useState } from "react";

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path d="M4 16h16a1 1 0 0 0 1-1v-2.2A6.8 6.8 0 0 0 14.2 6V4.5a1.7 1.7 0 1 0-3.4 0V6a6.8 6.8 0 0 0-6.8 6.8V15a1 1 0 0 0 1 1Z" fill="#fff" opacity="0.95" />
        <rect x="3" y="17" width="18" height="1.8" rx="0.9" fill="#fff" opacity="0.85" />
      </svg>
    </span>
  );
}

const NAV_LINKS = [
  { href: "/#discover", label: "Discover" },
  { href: "/#how", label: "How it works" },
  { href: "/#promise", label: "Our promise" },
];

export function SiteNav({ action }: { action?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="tg-nav">
      <nav className="tg-nav-inner" aria-label="Primary">
        <Link href="/" className="tg-logo" aria-label="Twiggy home">
          <BrandMark />
          <span className="brand-name">Twiggy <span>Genie</span></span>
        </Link>
        <div className="tg-nav-links">
          {NAV_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="tg-nav-link">{l.label}</Link>
          ))}
        </div>
        <div className="tg-nav-cta">
          {action ?? (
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
          <Link href="/chat" onClick={() => setOpen(false)} className="tg-btn-dark">Ask Genie</Link>
          <Link href="/login" onClick={() => setOpen(false)}>Sign in</Link>
          <Link href="/signup" onClick={() => setOpen(false)}>Create account</Link>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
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
            <li><Link href="/tasting">Quick tasting session</Link></li>
          </ul>
        </div>
        <div>
          <p className="tg-footer-title">Your space</p>
          <ul>
            <li><Link href="/chat">Your Genie</Link></li>
            <li><Link href="/onboarding">Taste profile</Link></li>
            <li><Link href="/signup">Create account</Link></li>
            <li><Link href="/login">Sign in</Link></li>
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
