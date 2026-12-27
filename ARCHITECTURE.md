# Architecture (as built)

One Next.js app serves the web UI, the chat agent, and the remote MCP server.
All three call the same trusted commerce services — the model proposes,
server code disposes.

```text
Browser pages (/explore, /chat, /checkout, /orders, /settings)
        | cookies (accounts) or Bearer (tasting session)
        v
API routes (/api/genie, /api/cart, /api/preview, /api/orders, /api/profile)
        |
External MCP client (Bearer token)                    SSE stream
        |                                             (/orders/[id]/events,
        v                                              4s poll of trackOrder)
  /mcp (Streamable HTTP, stateless) --> lib/commerce.ts + lib/policy.ts
                                                      |
                                                      v
                                              PostgreSQL (Neon, Prisma)
```

- **Stack:** TypeScript strict, Next.js App Router, Prisma on Neon Postgres, Vercel AI SDK + Meta Muse Spark 1.3 for Genie, official MCP TypeScript SDK (stateless Streamable HTTP). Deployed on Vercel as a single service.
- **Identity:** one `EvalUser` row per caller. Better Auth accounts link via `managedSub` (auto-provisioned on signup); eval tokens are opaque bearer strings (sha256 at rest). Commerce only ever sees the `EvalUser` id. Auth cookies are `httpOnly` + `secure` in production.

## Data model

- `EvalUser`: profile (city, diet, allergens, budget, `addressLine`, lat/lng) + optional `managedSub` link. Address is required to preview or place an order.
- `Restaurant` / `Dish`: seed catalog, source IDs preserved (`R…`/`D…`).
- `Cart` (one per user, single `restaurantId` binding) + `CartItem`.
- `Confirmation`: unguessable id, user, cart hash + total snapshot, expiry (15 min), single-use atomic consume.
- `Order` + immutable `OrderItem` snapshots (name/price copied at placement).

## Trust boundary

All mutations flow through `lib/commerce.ts`, which validates identity, reloads profile/cart/prices from the database, enforces diet/allergen/budget/open-status/ownership, and writes atomically where races matter. The LLM, client totals, caller-supplied user IDs, and seed description text are never trusted for security decisions. `place_order` exists only as a server function behind an explicit client `confirmationId` — the model has no such tool.

## Order lifecycle

Simulated lazily from `placedAt` via `statusAt()` — no workers, no timers:
`PLACED → ACCEPTED (+10s) → PREPARING (+20s) → OUT_FOR_DELIVERY (+22m) → DELIVERED (+47m)`.
`trackOrder`, order history, and the SSE stream derive status on read (and persist
the advance on track). Cancellation is allowed in PLACED/ACCEPTED/PREPARING only.

## Trade-offs

- **Lazy lifecycle over workers/queues:** deterministic, zero infra, and trivially testable (`statusAt` is pure). Cost: status only advances when something reads the order — fine for a simulation, wrong for real dispatch.
- **Better Auth over Managed Neon Auth:** accounts work today with no external dependency; the `managedSub` link keeps the managed-JWT path open without a second user system.
- **Stateless MCP:** no sticky sessions, so any client works against any instance; all state lives in Postgres.
- **No persisted chat history:** each turn gets a trusted server-built profile + cart snapshot instead. Multi-turn edits work; long conversational memory across sessions does not — a deliberate privacy/simplicity cut for the submission.
- **Single service:** UI, agent, and MCP deploy as one unit. If load ever demands it, `lib/commerce.ts` is already the seam to split on.
