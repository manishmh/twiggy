// Browser session helper: server-verified account state plus a per-account
// onboarding-completion flag. The flag is client-side on purpose: no schema
// change needed, and the worst case (a second device) is a prefilled form.
"use client";

import { useEffect, useState } from "react";

export interface SessionProfile {
  id: string;
  city: string;
  diet: string;
}

type Status = "loading" | "signed-in" | "signed-out";

const FLAG_KEY = "twiggy_onboarded_uid";

export function useSessionUser(): { status: Status; profile: SessionProfile | null } {
  const [status, setStatus] = useState<Status>("loading");
  const [profile, setProfile] = useState<SessionProfile | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch("/api/profile");
        if (!live) return;
        if (res.ok) {
          const data = await res.json();
          setProfile({ id: data.profile.id, city: data.profile.city, diet: data.profile.diet });
          setStatus("signed-in");
        } else {
          setStatus("signed-out");
        }
      } catch {
        if (live) setStatus("signed-out");
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  return { status, profile };
}

function readFlag(): string | null {
  try {
    return localStorage.getItem(FLAG_KEY);
  } catch {
    return null;
  }
}

export function hasCompletedOnboarding(userId: string): boolean {
  return readFlag() === userId;
}

export function markOnboardingComplete(userId: string): void {
  try {
    localStorage.setItem(FLAG_KEY, userId);
  } catch {
    /* private mode: the next visit simply shows the prefilled form again */
  }
}

/** Tasting (eval-token) session only. The onboarding flag belongs to the account. */
export function clearTastingSession(): void {
  try {
    localStorage.removeItem("twiggy_session");
  } catch {
    /* ignore */
  }
}
