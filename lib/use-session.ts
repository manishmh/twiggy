// Browser session helper: server-verified account state for session-aware UI
// (nav, footer). Route protection lives in server gates (lib/server-session),
// never in local storage.
"use client";

import { useEffect, useState } from "react";

export interface SessionProfile {
  id: string;
  city: string;
  diet: string;
}

type Status = "loading" | "signed-in" | "signed-out";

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

/** Tasting (eval-token) session only. */
export function clearTastingSession(): void {
  try {
    localStorage.removeItem("twiggy_session");
  } catch {
    /* ignore */
  }
}
