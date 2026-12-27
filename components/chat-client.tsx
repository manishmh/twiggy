"use client";

import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { BrandMark } from "@/components/site-chrome";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  { id: "veg", label: "Veg", hint: "No meat, fish or egg" },
  { id: "jain", label: "Jain", hint: "Jain-friendly only" },
  { id: "eggetarian", label: "Eggetarian", hint: "Veg plus egg" },
  { id: "nonveg", label: "Non-veg", hint: "Everything" },
];

const SUGGESTIONS = [
  "Find me a veg lunch under Rs 350",
  "Show South Indian restaurants near me",
  "Something spicy and non-veg for dinner",
];

interface Session {
  token: string;
  city: string;
  diet: string;
  kind: "eval" | "account";
  email?: string;
}

interface CartLine {
  dishId: string;
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

interface CartData {
  restaurantId: string | null;
  lines: CartLine[];
  total: number;
  etaMinutes: number | null;
  locationApproximate: boolean;
  checks: string[];
}

interface PreviewData {
  confirmationId: string | null;
  restaurantId: string;
  lines: CartLine[];
  total: number;
  etaMinutes: number;
  locationApproximate: boolean;
  checks: string[];
  needsHighValueConfirm: boolean;
  expiresAt: string | null;
}

interface RestaurantHit {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  priceBand: number;
  isOpen: boolean;
  etaMinutes: number;
  locationApproximate: boolean;
}

interface MenuDish {
  id: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
  dietAllowed: boolean;
  allergenConflict: boolean;
}

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants",
  get_menu: "Reading menu",
  add_to_cart: "Adding to cart",
  update_cart_item: "Updating cart",
  view_cart: "Checking cart",
  preview_order: "Preparing preview",
  track_order: "Tracking order",
  cancel_order: "Cancelling order",
  clear_cart: "Clearing cart",
};

function toolInfo(part: any): { name: string; label: string; state: string; output: any } | null {
  const t = part?.type;
  if (typeof t !== "string") return null;
  let name: string | null = null;
  if (t === "dynamic-tool") name = part.toolName ?? null;
  else if (t.startsWith("tool-")) name = t.slice("tool-".length);
  if (!name) return null;
  return { name, label: TOOL_LABELS[name] ?? name, state: String(part.state ?? ""), output: part.output };
}

function findLatestPreview(messages: UIMessage[]): PreviewData | null {
  let found: PreviewData | null = null;
  for (const m of messages) {
    for (const p of (m.parts ?? []) as any[]) {
      const info = toolInfo(p);
      if (!info || info.name !== "preview_order" || !p?.output || p.output.error) continue;
      const pv = (p.output.preview ?? p.output) as PreviewData;
      if (pv && typeof pv.confirmationId === "string") found = pv;
    }
  }
  return found;
}

function textOf(message: UIMessage): string {
  return ((message.parts ?? []) as any[])
    .filter((p) => p?.type === "text")
    .map((p) => p.text)
    .join("");
}

function authHeaders(session: Session, extra: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = { ...extra };
  if (session.token) h.Authorization = `Bearer ${session.token}`;
  return h;
}

export default function ChatClient() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    (async () => {
      // 1. Account session (Better Auth cookie). Fresh accounts never reach
      // this client: the /chat server gate sends them to /onboarding first.
      try {
        const me = await fetch("/api/profile");
        if (me.ok) {
          const data = await me.json();
          let email: string | undefined;
          try {
            const raw = localStorage.getItem("twiggy_session");
            if (raw) email = JSON.parse(raw)?.email;
          } catch {
            /* display-only nicety */
          }
          setSession({ token: "", city: data.profile.city, diet: data.profile.diet, kind: "account", email });
          return;
        }
      } catch {
        /* fall through to the stored tasting token */
      }
      // 2. Tasting session (eval bearer token in local storage).
      try {
        const raw = localStorage.getItem("twiggy_session");
        if (raw) {
          const s = JSON.parse(raw);
          if (s?.token) {
            const check = await fetch("/api/profile", {
              headers: { Authorization: `Bearer ${s.token}` },
            });
            if (check.ok) {
              setSession({ kind: "eval", ...s });
              return;
            }
            localStorage.removeItem("twiggy_session");
          }
        }
      } catch {
        /* ignore */
      }
      setDenied(true);
    })();
  }, [router]);

  useEffect(() => {
    if (denied) router.replace("/login?from=/chat");
  }, [denied, router]);

  if (!session) {
    return (
      <main className="onboard-wrap">
        <p className="onboard-sub">{denied ? "Redirecting to sign in…" : "Finding your seat…"}</p>
      </main>
    );
  }

  return (
    <ChatView
      key={`${session.kind}:${session.token || session.email}`}
      session={session}
      onSignOut={async () => {
        if (session.kind === "account") {
          try {
            await authClient.signOut();
          } catch {
            /* best effort: clearing local state still signs out */
          }
        }
        localStorage.removeItem("twiggy_session");
        router.replace("/");
      }}
    />
  );
}

function RailProfileEditor({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  const [city, setCity] = useState(session.city);
  const [diet, setDiet] = useState(session.diet);
  const [budget, setBudget] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNote("");
    try {
      const body: Record<string, unknown> = { city, diet };
      if (budget.trim() !== "") {
        const n = Number(budget);
        if (!Number.isFinite(n) || n <= 0) throw new Error("Budget must be a positive number.");
        body.budget = n;
      }
      if (address.trim() !== "") body.addressLine = address.trim();
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: authHeaders(session, { "content-type": "application/json" }),
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not save profile.");
      try {
        const raw = localStorage.getItem("twiggy_session");
        if (raw) {
          const s = JSON.parse(raw);
          localStorage.setItem("twiggy_session", JSON.stringify({ ...s, city: data.profile.city, diet: data.profile.diet }));
        }
      } catch {
        /* ignore */
      }
      setNote("Profile saved. New chats use these values.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rail-profile">
      <button type="button" className="rail-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {open ? "Hide profile" : "Edit profile"}
      </button>
      {open && (
        <form onSubmit={save}>
          <span className="field-label">City</span>
          <div className="pick-grid" role="group" aria-label="Profile city">
            {CITIES.map((c) => (
              <button key={c} type="button" className="pick" aria-pressed={city === c} onClick={() => setCity(c)}>
                {c}
              </button>
            ))}
          </div>
          <span className="field-label">Diet</span>
          <div className="pick-grid four" role="group" aria-label="Profile diet">
            {DIETS.map((d) => (
              <button key={d.id} type="button" className="pick" aria-pressed={diet === d.id} onClick={() => setDiet(d.id)} title={d.hint}>
                {d.label}
              </button>
            ))}
          </div>
          <label className="field-label" htmlFor="rail-budget">Budget (Rs, optional)</label>
          <div className="input-wrap with-currency">
            <span className="currency" aria-hidden="true">Rs</span>
            <input
              id="rail-budget"
              className="text-input"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              inputMode="numeric"
              placeholder="leave blank to keep"
            />
          </div>
          <label className="field-label" htmlFor="rail-address">Delivery address (optional)</label>
          <div className="input-wrap">
            <input
              id="rail-address"
              className="text-input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              autoComplete="street-address"
              placeholder="leave blank to keep"
            />
          </div>
          {note && <p role="status" className="cart-note">{note}</p>}
          <button type="submit" disabled={saving} className="rail-btn">{saving ? "Saving…" : "Save profile"}</button>
        </form>
      )}
    </div>
  );
}

function RestaurantCards({ items }: { items: RestaurantHit[] }) {
  const shown = items.slice(0, 6);
  return (
    <div className="food-cards">
      {shown.map((r) => (
        <div key={r.id} className="food-card">
          <div>
            <span className="fname">{r.name}</span>
            <span className={r.isOpen ? "badge open" : "badge closed"}>{r.isOpen ? "Open" : "Closed"}</span>
            <div className="fmeta">
              {r.cuisine} · ★ {r.rating.toFixed(1)} · {"₹".repeat(Math.max(1, Math.min(4, r.priceBand)))} · ~{r.etaMinutes} min{r.locationApproximate ? " (city centre)" : ""}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DishCards({ restaurant, dishes }: { restaurant: { name: string }; dishes: MenuDish[] }) {
  const shown = dishes.slice(0, 8);
  return (
    <div className="food-cards">
      {shown.map((d) => (
        <div key={d.id} className="food-card">
          <div>
            <span className={`veg-dot ${d.vegType === "veg" ? "veg" : d.vegType === "egg" ? "egg" : "nonveg"}`} aria-hidden="true" />
            <span className="fname">{d.name}</span>
            <div className="fmeta">
              ★ {d.rating.toFixed(1)} · spice {d.spiceLevel}/5 · {d.prepMinutes} min
              {d.jainFriendly ? " · Jain-friendly" : ""}
              {d.allergens.length > 0 ? ` · contains ${d.allergens.join(", ")}` : ""}
              {!d.dietAllowed ? " · not for your diet" : ""}
              {d.allergenConflict ? " · allergen conflict" : ""}
            </div>
            <div className="fmeta">{restaurant.name}</div>
          </div>
          <span className="fprice">Rs {d.price}</span>
        </div>
      ))}
    </div>
  );
}

function ToolOutput({ part }: { part: any }) {
  const info = toolInfo(part);
  if (!info || info.state !== "output-available" || !part.output || part.output.error) return null;
  if (info.name === "search_restaurants" && Array.isArray(part.output.restaurants)) {
    return <RestaurantCards items={part.output.restaurants} />;
  }
  if (info.name === "get_menu" && Array.isArray(part.output.dishes)) {
    return <DishCards restaurant={part.output.restaurant ?? { name: "" }} dishes={part.output.dishes} />;
  }
  return null;
}

function ChatView({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/genie",
        headers: () => authHeaders(session),
      }),
    [session.token],
  );
  const { messages, sendMessage, status, error, stop, regenerate } = useChat({ transport });
  const [input, setInput] = useState("");
  const [cart, setCart] = useState<CartData | null>(null);
  const [cartNote, setCartNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [orderMsg, setOrderMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [placedFor, setPlacedFor] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const bottomRef = useRef<HTMLDivElement>(null);

  const busy = status === "streaming" || status === "submitted";

  const refreshCart = useCallback(async () => {
    try {
      const res = await fetch("/api/cart", { headers: authHeaders(session) });
      if (res.status === 401) {
        setCartNote("Session expired — please sign in again.");
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setCart(data.cart);
        setCartNote("");
      } else {
        setCartNote(data?.error?.message ?? "Could not load cart.");
      }
    } catch {
      setCartNote("Could not load cart.");
    }
  }, [session.token]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  // Harvest grounded restaurant names from tool outputs for the cart panel.
  useEffect(() => {
    const found: Record<string, string> = {};
    for (const m of messages) {
      for (const p of (m.parts ?? []) as any[]) {
        const info = toolInfo(p);
        if (!info || info.state !== "output-available" || !p?.output || p.output.error) continue;
        if (info.name === "search_restaurants" && Array.isArray(p.output.restaurants)) {
          for (const r of p.output.restaurants) if (r?.id && r?.name) found[r.id] = r.name;
        }
        if (info.name === "get_menu" && p.output.restaurant?.id && p.output.restaurant?.name) {
          found[p.output.restaurant.id] = p.output.restaurant.name;
        }
      }
    }
    if (Object.keys(found).length > 0) setNames((prev) => ({ ...found, ...prev }));
  }, [messages]);

  useEffect(() => {
    if (status === "ready") refreshCart();
  }, [status, messages.length, refreshCart]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, status]);

  const preview = findLatestPreview(messages);
  const showPreview = preview && preview.confirmationId !== placedFor ? preview : null;

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setOrderMsg(null);
    await sendMessage({ text });
  }

  function sendSuggestion(text: string) {
    if (busy) return;
    setOrderMsg(null);
    sendMessage({ text });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  async function confirm() {
    if (!showPreview?.confirmationId || confirming) return;
    setConfirming(true);
    setOrderMsg(null);
    try {
      const res = await fetch("/api/genie", {
        method: "POST",
        headers: authHeaders(session, { "content-type": "application/json" }),
        body: JSON.stringify({ confirmationId: showPreview.confirmationId }),
      });
      const data = await res.json();
      if (res.ok) {
        setPlacedFor(showPreview.confirmationId);
        setOrderMsg({ ok: true, text: `Order placed — ${data.order.orderId.slice(0, 8)} · Rs ${data.order.total} · arriving in ~${data.order.etaMinutes} min.` });
      } else {
        setOrderMsg({ ok: false, text: `Could not place order: ${data?.error?.message ?? "unknown error"} — ask Genie for a fresh preview.` });
      }
    } catch {
      setOrderMsg({ ok: false, text: "Network error. The order may not have gone through — check with Genie before retrying." });
    } finally {
      setConfirming(false);
      refreshCart();
    }
  }

  const cartRestaurant = cart?.restaurantId ? (names[cart.restaurantId] ?? null) : null;

  return (
    <div className="app">
      <aside className="rail" aria-label="Session">
        <div className="brand">
          <BrandMark />
          <span className="brand-name">Twiggy <span>Genie</span></span>
        </div>
        <div className="rail-profile">
          <b>{session.city}</b> · {session.diet}<br />
          {session.kind === "account" ? `Account${session.email ? ` · ${session.email}` : ""}` : "Tasting session"}
        </div>
        {session.kind === "account" && <RailProfileEditor session={session} />}
        <div className="rail-spacer" />
        <nav aria-label="Session actions">
          <Link className="rail-btn" href="/settings">Settings</Link>
          <button className="rail-btn danger" onClick={onSignOut}>Sign out</button>
        </nav>
      </aside>
      <div className="main">
        <section className="chat-col" aria-label="Chat">
          <div className="chat-head">
            <h2>Order with Genie</h2>
            <span className="ctx">{session.city} · {session.diet}</span>
          </div>
          <div className="thread" aria-live="polite">
            {messages.length === 0 && (
              <div className="welcome">
                <h3>What are you craving?</h3>
                <p>Genie searches real restaurants, respects your diet and Rs budget, and only orders when you confirm.</p>
                <div className="suggest">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => sendSuggestion(s)} disabled={busy}>{s}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={m.role === "user" ? "msg-user" : "msg-ai"}>
                {m.role === "assistant" && (m.parts as any[]).some((p) => toolInfo(p)) && (
                  <div className="tool-row" aria-label="Genie activity">
                    {(m.parts as any[]).map((p, i) => {
                      const info = toolInfo(p);
                      if (!info) return null;
                      const bad = info.state.includes("error");
                      const running = info.state.includes("stream") || info.state.includes("input");
                      const cls = bad ? "tool-chip err" : running ? "tool-chip" : "tool-chip done";
                      return <span key={i} className={cls}>{running ? "…" : bad ? "!" : "✓"} {info.label}</span>;
                    })}
                  </div>
                )}
                {textOf(m) && <p style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{textOf(m)}</p>}
                {m.role === "assistant" && (m.parts as any[]).map((p, i) => <ToolOutput key={i} part={p} />)}
              </div>
            ))}
            {busy && <p className="typing">Genie is working… <button className="stop-btn" style={{ height: 32 }} onClick={() => stop()}>Stop</button></p>}
            {error && (
              <p role="alert" className="inline-err">
                Something went wrong: {error.message}. <button className="stop-btn" style={{ height: 32 }} onClick={() => regenerate()}>Retry</button>
              </p>
            )}
            {showPreview && (
              <div className="preview-card" aria-label="Order preview">
                <h4>Ready to order · Rs {showPreview.total}</h4>
                <ul>
                  {showPreview.lines.map((l) => (
                    <li key={l.dishId}>{l.name} × {l.qty} — Rs {l.lineTotal}</li>
                  ))}
                </ul>
                <div className="preview-meta">
                  <span>ETA ~{showPreview.etaMinutes} min{showPreview.locationApproximate ? " (city-centre estimate)" : ""}</span>
                  {showPreview.checks.filter((c) => c !== "cart is empty").map((c) => <span key={c}>· {c}</span>)}
                </div>
                {showPreview.needsHighValueConfirm ? (
                  <p className="inline-err">Above Rs 2,000 — reply to confirm the higher total first, then a new preview will appear.</p>
                ) : (
                  <button onClick={confirm} disabled={confirming} className="cta" style={{ marginTop: 0 }}>
                    {confirming ? "Placing…" : `Confirm · pay Rs ${showPreview.total}`}
                  </button>
                )}
              </div>
            )}
            {orderMsg && (
              <p role="status" className={orderMsg.ok ? "status-ok" : "inline-err"}>{orderMsg.text}</p>
            )}
            <div ref={bottomRef} />
          </div>
          <form className="composer" onSubmit={send}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask for food, edit your cart, track an order…"
              aria-label="Message Genie"
              rows={1}
            />
            <button type="submit" disabled={busy || !input.trim()} className="send-btn">Send</button>
          </form>
          <div className="composer-hint">Enter to send · Shift+Enter for a new line</div>
        </section>
        <aside className="cart-panel" aria-label="Live cart">
          <h2>Your cart</h2>
          {!cart ? (
            <p className="cart-note">{cartNote || "Loading…"}</p>
          ) : cart.lines.length === 0 ? (
            <div className="cart-empty">
              <span className="big" aria-hidden="true">🍽</span>
              Empty for now.
              <br />Ask Genie to find something tasty.
            </div>
          ) : (
            <>
              {cartRestaurant && <p className="cart-rest">{cartRestaurant}</p>}
              <ul className="cart-lines">
                {cart.lines.map((l) => (
                  <li key={l.dishId}>
                    <span>{l.name} <span className="qty">× {l.qty}</span></span>
                    <span>Rs {l.lineTotal}</span>
                  </li>
                ))}
              </ul>
              <div className="cart-total"><span>Subtotal</span><span>Rs {cart.total}</span></div>
              {cart.etaMinutes !== null && (
                <p className="cart-note">ETA ~{cart.etaMinutes} min{cart.locationApproximate ? " (city-centre estimate)" : ""}</p>
              )}
              {cart.checks.filter((c) => c !== "cart is empty").map((c) => (
                <p key={c} className="cart-check">· {c}</p>
              ))}
              <p className="cart-note">Edit the cart by chatting — try “make it two”.</p>
            </>
          )}
          {cartNote && cart && <p className="inline-err">{cartNote}</p>}
        </aside>
      </div>
    </div>
  );
}
