// Browser session helper: server-verified account state for session-aware UI
// (nav, footer). Route protection lives in server gates (lib/server-session),
// never in local storage.
"use client";

import { useCallback, useEffect, useState } from "react";

export interface SessionProfile {
  id: string;
  city: string;
  diet: string;
}

type Status = "loading" | "signed-in" | "signed-out";

const PROFILE_CHANGED = "twiggy:profile-changed";

/** Broadcast a saved profile so the topbar and other consumers update at once. */
export function signalProfileChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROFILE_CHANGED));
}

export function useSessionUser(): {
  status: Status;
  profile: SessionProfile | null;
  refresh: () => Promise<void>;
} {
  const [status, setStatus] = useState<Status>("loading");
  const [profile, setProfile] = useState<SessionProfile | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/profile");
      if (res.ok) {
        const data = await res.json();
        setProfile({ id: data.profile.id, city: data.profile.city, diet: data.profile.diet });
        setStatus("signed-in");
      } else {
        setProfile(null);
        setStatus("signed-out");
      }
    } catch {
      setStatus("signed-out");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onChanged = () => void refresh();
    window.addEventListener(PROFILE_CHANGED, onChanged);
    return () => window.removeEventListener(PROFILE_CHANGED, onChanged);
  }, [refresh]);

  return { status, profile, refresh };
}

/** Tasting (eval-token) session only. */
export function clearTastingSession(): void {
  try {
    localStorage.removeItem("twiggy_session");
  } catch {
    /* ignore */
  }
}
