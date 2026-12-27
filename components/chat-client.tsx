"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import { authClient } from "@/lib/auth-client";
import { useCart, signalCartChanged } from "@/components/cart-context";
import CartPanel from "@/components/cart-panel";
import type { ActiveOrderCard } from "@/lib/order-history";
import type { Preferences } from "@/lib/preferences";
import {
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  RefreshIcon,
  SendIcon,
  ShieldIcon,
  SparkleIcon,
  StarIcon,
} from "@/components/icons";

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

const SUGGESTIONS = [
  "Veg lunch under Rs 350 with no peanuts",
  "Something spicy that arrives in 30 minutes",
  "South Indian dinner for two",
];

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

function authHeaders(session: Session, extra: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = { ...extra };
  if (session.token) h.Authorization = `Bearer ${session.token}`;
  return h;
}

function toolInfo(part: unknown): { name: string; label: string; state: string; output: Record<string, unknown> | null } | null {
  if (!part || typeof part !== "object") return null;
  const p = part as Record<string, unknown>;
  const t = p.type;
  if (typeof t !== "string") return null;
  let name: string | null = null;
  if (t === "dynamic-tool") name = typeof p.toolName === "string" ? p.toolName : null;
  else if (t.startsWith("tool-")) name = t.slice("tool-".length);
  if (!name) return null;
  return {
    name,
    label: TOOL_LABELS[name] ?? name,
    state: String(p.state ?? ""),
    output: p.output && typeof p.output === "object" ? (p.output as Record<string, unknown>) : null,
  };
}

function findLatestPreview(messages: UIMessage[]): PreviewData | null {
  let found: PreviewData | null = null;
  for (const m of messages) {
    for (const p of (m.parts ?? []) as unknown[]) {
      const info = toolInfo(p);
      if (!info || info.name !== "preview_order" || !info.output || info.output.error) continue;
      const pv = (info.output.preview ?? info.output) as PreviewData;
      if (pv && typeof pv.confirmationId === "string") found = pv;
    }
  }
  return found;
}

function textOf(message: UIMessage): string {
  return ((message.parts ?? []) as unknown[])
    .filter((p): p is { type: string; text: string } =>
      Boolean(p && typeof p === "object" && (p as Record<string, unknown>).type === "text" && typeof (p as Record<string, unknown>).text === "string"),
    )
    .map((p) => p.text)
    .join("");
}

function RestaurantCards({ items }: { items: RestaurantHit[] }) {
  return (
    <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
      {items.slice(0, 6).map((r) => (
        <Link
          key={r.id}
          href={`/explore/${r.id}`}
          className="rounded-xl border border-line bg-card p-3 transition-colors hover:border-accent"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-sm font-bold">{r.name}</p>
            <span className={`flex-none rounded-full px-2 py-0.5 font-code text-[10px] font-bold ${r.isOpen ? "bg-leaf-soft text-leaf" : "bg-clay-soft text-clay"}`}>
              {r.isOpen ? "OPEN" : "CLOSED"}
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-muted">
            {r.cuisine} · {"₹".repeat(Math.max(1, Math.min(4, r.priceBand)))} · ~{r.etaMinutes} min
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-xs font-semibold text-ink">
            <span className="inline-flex items-center gap-1 text-leaf"><StarIcon className="h-3.5 w-3.5" /> {r.rating.toFixed(1)}</span>
            <span className="text-faint">·</span>
            <span>{r.locationApproximate ? "City-centre ETA" : "Address-based ETA"}</span>
          </p>
        </Link>
      ))}
    </div>
  );
}

function DishCards({ restaurant, dishes }: { restaurant: { name?: string }; dishes: MenuDish[] }) {
  return (
    <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
      {dishes.slice(0, 8).map((d) => (
        <div key={d.id} className="rounded-xl border border-line bg-card p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">
                <span className={`veg-dot ${d.vegType === "veg" ? "veg" : d.vegType === "egg" ? "egg" : "nonveg"}`} aria-hidden="true" />
                {d.name}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                ★ {d.rating.toFixed(1)} · spice {d.spiceLevel}/5 · ~{d.prepMinutes} min
                {d.jainFriendly ? " · Jain-friendly" : ""}
                {d.allergens.length > 0 ? ` · contains ${d.allergens.join(", ")}` : ""}
                {!d.dietAllowed ? " · not for your diet" : ""}
                {d.allergenConflict ? " · allergen conflict" : ""}
              </p>
              {restaurant?.name && <p className="mt-0.5 truncate text-xs text-faint">{restaurant.name}</p>}
            </div>
            <span className="flex-none font-code text-sm font-bold text-accent-deep">Rs {d.price}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function ToolOutput({ part }: { part: unknown }) {
  const info = toolInfo(part);
  if (!info || info.state !== "output-available" || !info.output || info.output.error) return null;
  if (info.name === "search_restaurants" && Array.isArray(info.output.restaurants)) {
    return <RestaurantCards items={info.output.restaurants as RestaurantHit[]} />;
  }
  if (info.name === "get_menu" && Array.isArray(info.output.dishes)) {
    return (
      <DishCards
        restaurant={(info.output.restaurant as { name?: string }) ?? {}}
        dishes={info.output.dishes as MenuDish[]}
      />
    );
  }
  return null;
}

/** G3: live status pushed into the chat surface from /api/orders/[id]/events. */
function LiveOrderStrip({ initial }: { initial: ActiveOrderCard[] }) {
  const [orders, setOrders] = useState(initial);

  useEffect(() => {
    setOrders(initial);
  }, [initial]);

  const orderKey = orders.map((o) => o.orderId).join(",");
  useEffect(() => {
    const sources = orders
      .filter((o) => !["DELIVERED", "CANCELLED"].includes(o.status))
      .map((o) => {
        const es = new EventSource(`/api/orders/${o.orderId}/events`);
        es.addEventListener("status", (ev) => {
          try {
            const data = JSON.parse((ev as MessageEvent).data) as { orderId: string; status: string };
            setOrders((prev) => prev.map((x) => (x.orderId === data.orderId ? { ...x, status: data.status } : x)));
          } catch {
            /* keep last known status */
          }
        });
        return es;
      });
    return () => sources.forEach((es) => es.close());
    // Reconnect only when the set of active orders changes; status events
    // update local state without tearing down the streams.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderKey]);

  if (orders.length === 0) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Active orders">
      {orders.map((o) => (
        <Link
          key={o.orderId}
          href={`/orders/${o.orderId}`}
          className="inline-flex items-center gap-2 rounded-full border border-leaf/30 bg-leaf-soft/70 px-3.5 py-1.5 text-xs font-semibold text-leaf transition-colors hover:border-leaf"
        >
          <span className="h-2 w-2 rounded-full bg-leaf" aria-hidden="true" />
          <span>{o.restaurantName}</span>
          <span className="font-code font-bold">{o.status.replaceAll("_", " ")}</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      ))}
    </div>
  );
}

export default function ChatClient({
  preferences,
  activeOrders,
}: {
  preferences: Preferences;
  activeOrders: ActiveOrderCard[];
}) {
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
            if (raw) email = (JSON.parse(raw) as { email?: string })?.email;
            localStorage.removeItem("twiggy_session");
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
          const s = JSON.parse(raw) as { token?: string; city?: string; diet?: string };
          if (s?.token) {
            const check = await fetch("/api/profile", {
              headers: { Authorization: `Bearer ${s.token}` },
            });
            if (check.ok) {
              setSession({
                kind: "eval",
                token: s.token,
                city: s.city ?? "Bengaluru",
                diet: s.diet ?? "veg",
              });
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
  }, []);

  useEffect(() => {
    if (denied) router.replace("/login?from=/chat");
  }, [denied, router]);

  if (!session) {
    return (
      <div className="rounded-card border border-line bg-card p-12 text-center shadow-card">
        <p className="text-sm text-muted">{denied ? "Redirecting to sign in…" : "Finding your seat…"}</p>
      </div>
    );
  }

  return (
    <ChatView
      key={`${session.kind}:${session.token || session.email}`}
      session={session}
      preferences={preferences}
      activeOrders={activeOrders}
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

function ChatView({
  session,
  preferences,
  activeOrders,
  onSignOut,
}: {
  session: Session;
  preferences: Preferences;
  activeOrders: ActiveOrderCard[];
  onSignOut: () => void;
}) {
  const router = useRouter();
  const { refresh: refreshCart, openDrawer } = useCart();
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
  const [confirming, setConfirming] = useState(false);
  const [orderMsg, setOrderMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [placedFor, setPlacedFor] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const busy = status === "streaming" || status === "submitted";

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  useEffect(() => {
    if (status === "ready") {
      void refreshCart();
      signalCartChanged();
    }
  }, [status, messages.length, refreshCart]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, status]);

  const preview = findLatestPreview(messages);
  const showPreview = preview && preview.confirmationId !== placedFor ? preview : null;

  function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setOrderMsg(null);
    void sendMessage({ text });
  }

  function sendSuggestion(text: string) {
    if (busy) return;
    setOrderMsg(null);
    void sendMessage({ text });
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
        setOrderMsg({
          ok: true,
          text: `Order placed — ${data.order.orderId.slice(0, 8)} · Rs ${data.order.total} · arriving in ~${data.order.etaMinutes} min.`,
        });
        router.refresh();
      } else {
        setOrderMsg({ ok: false, text: `Could not place order: ${data?.error?.message ?? "unknown error"} — ask Genie for a fresh preview.` });
      }
    } catch {
      setOrderMsg({ ok: false, text: "Network error. The order may not have gone through — check with Genie before retrying." });
    } finally {
      setConfirming(false);
      void refreshCart();
      signalCartChanged();
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 font-code text-[11px] font-bold uppercase tracking-[0.09em] text-accent">
            <SparkleIcon className="h-3.5 w-3.5" /> Genie · your food assistant
          </p>
          <h1 className="mt-1 font-brand text-3xl font-medium tracking-[-0.02em] sm:text-4xl">
            What are you craving?
          </h1>
          <p className="mt-1.5 text-[15px] text-muted">
            Real restaurants, strict guardrails, and a preview you approve before anything is ordered.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold capitalize text-muted">
            {session.city} · {session.diet}
          </span>
          <button
            type="button"
            onClick={openDrawer}
            className="cursor-pointer rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-accent"
          >
            View full cart
          </button>
        </div>
      </div>

      <LiveOrderStrip initial={activeOrders} />

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-card shadow-card" aria-label="Genie chat">
          <div className="flex items-center justify-between gap-3 border-b border-line bg-paper px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-accent">
                <SparkleIcon className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold leading-tight">Chat with Genie</h2>
                <p className="text-xs text-muted">Streaming answers · visible tool calls</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-leaf">
              <ShieldIcon className="h-4 w-4" /> <span className="hidden sm:inline">Diet &amp; allergen safe</span>
            </div>
          </div>

          <div className="thread flex flex-col gap-3.5 overflow-y-auto px-4 py-5 sm:px-5" style={{ minHeight: "460px", maxHeight: "calc(100vh - 360px)" }} aria-live="polite">
            {messages.length === 0 && (
              <div className="rounded-2xl border border-dashed border-line bg-paper p-5 text-center sm:p-7">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                  <SparkleIcon className="h-6 w-6" />
                </span>
                <h3 className="mt-3 font-brand text-2xl font-medium tracking-[-0.01em]">Order in plain words</h3>
                <p className="mx-auto mt-1.5 max-w-[460px] text-sm leading-relaxed text-muted">
                  Ask for a dish, a budget, an ETA, or a diet. Genie checks the real menu and never orders without your confirmation.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => sendSuggestion(s)}
                      disabled={busy}
                      className="cursor-pointer rounded-full border-[1.5px] border-line bg-card px-3.5 py-2 text-xs font-semibold transition-colors hover:border-accent hover:text-accent-deep disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>

                {preferences.hasHistory && preferences.favoriteDishes.length > 0 && (
                  <div className="mt-5 border-t border-line pt-4 text-left">
                    <p className="font-code text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
                      Your usual · from past orders
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {preferences.favoriteDishes.slice(0, 3).map((d) => (
                        <button
                          key={d.dishId}
                          type="button"
                          disabled={busy}
                          onClick={() => sendSuggestion(`Add my usual ${d.name} from ${d.restaurantName}`)}
                          className="cursor-pointer rounded-full border border-accent/30 bg-accent-soft px-3.5 py-1.5 text-xs font-semibold text-accent-deep transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {d.name} · {d.restaurantName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={m.role === "user" ? "msg-user" : "msg-ai"}>
                {m.role === "assistant" && (m.parts as unknown[]).some((p) => toolInfo(p)) && (
                  <div className="tool-row" aria-label="Genie activity">
                    {(m.parts as unknown[]).map((p, i) => {
                      const info = toolInfo(p);
                      if (!info) return null;
                      const bad = info.state.includes("error");
                      const running = info.state.includes("stream") || info.state.includes("input");
                      const cls = bad ? "tool-chip err" : running ? "tool-chip" : "tool-chip done";
                      return <span key={i} className={cls}>{running ? "…" : bad ? "!" : "✓"} {info.label}</span>;
                    })}
                  </div>
                )}
                {textOf(m) && <p>{textOf(m)}</p>}
                {m.role === "assistant" && (m.parts as unknown[]).map((p, i) => <ToolOutput key={i} part={p} />)}
              </div>
            ))}

            {busy && (
              <p className="typing">
                Genie is working…
                <button type="button" className="stop-btn" onClick={() => stop()}>Stop</button>
              </p>
            )}
            {error && (
              <p role="alert" className="inline-err">
                Something went wrong: {error.message}.
                <button type="button" className="stop-btn" onClick={() => regenerate()}>
                  <RefreshIcon className="h-4 w-4" /> Retry
                </button>
              </p>
            )}

            {showPreview && (
              <div className="preview-card rounded-2xl border-2 border-accent bg-[#fff8f4] p-4" aria-label="Order preview">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-brand text-lg font-semibold">Ready to order</h3>
                  <span className="font-code text-lg font-bold text-accent-deep">Rs {showPreview.total}</span>
                </div>
                <ul className="my-2.5 grid list-none gap-1.5 p-0 text-sm">
                  {showPreview.lines.map((l) => (
                    <li key={l.dishId} className="flex justify-between gap-2 border-b border-dashed border-line pb-1.5 last:border-none">
                      <span>{l.name} <span className="text-muted">× {l.qty}</span></span>
                      <span className="font-code font-bold">Rs {l.lineTotal}</span>
                    </li>
                  ))}
                </ul>
                <p className="mb-2 text-xs text-muted">Reply <strong>yes</strong> or press Confirm below to place this exact order.</p>
                <div className="preview-meta flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 font-semibold text-ink">
                    <ClockIcon className="h-3.5 w-3.5 text-accent" /> ETA ~{showPreview.etaMinutes} min
                    {showPreview.locationApproximate ? " (city-centre estimate)" : ""}
                  </span>
                  {showPreview.checks.filter((c) => c !== "cart is empty").map((c) => (
                    <span key={c} className="inline-flex items-center gap-1 text-leaf">
                      <CheckIcon className="h-3.5 w-3.5" /> {c}
                    </span>
                  ))}
                </div>
                {showPreview.needsHighValueConfirm ? (
                  <p className="inline-err mt-3">
                    Above Rs 2,000 — reply to confirm the higher total first, then a new preview will appear.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={confirm}
                    disabled={confirming}
                    className="mt-3 w-full cursor-pointer rounded-xl bg-accent px-4 py-3 text-[15px] font-bold text-white transition-colors hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-60"
                  >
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

          <form className="composer border-t border-line bg-paper px-4 py-3 sm:px-5" onSubmit={send}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask for food, edit your cart, track an order…"
              aria-label="Message Genie"
              rows={1}
              className="flex-1 resize-none rounded-xl border-[1.5px] border-line bg-card px-3.5 py-2.5 text-sm leading-relaxed focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send message"
              className="flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-xl bg-accent text-white transition-colors hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-45"
            >
              <SendIcon className="h-5 w-5" />
            </button>
          </form>
          <p className="bg-paper px-5 pb-3 text-[11px] text-faint">Enter to send · Shift+Enter for a new line</p>
        </section>

        {/* Live cart panel — the same extended cart used in the topbar drawer */}
        <aside className="hidden rounded-card border border-line bg-card p-5 shadow-card xl:block" aria-label="Live cart">
          <CartPanel variant="inline" />
        </aside>
      </div>

      {session.kind === "account" && (
        <p className="mt-5 text-center text-xs text-muted">
          Signed in as {session.email ?? "your account"} ·{" "}
          <button type="button" onClick={onSignOut} className="cursor-pointer font-semibold text-accent-deep underline underline-offset-2 hover:text-accent">
            Sign out
          </button>
        </p>
      )}
    </div>
  );
}
