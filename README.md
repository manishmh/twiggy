# Twiggy Genie

An AI food-ordering agent for the India AI Open hackathon. Genie understands natural-language food requests, searches real restaurants, manages a cart, previews the order, and places it only after your explicit confirmation.

**Problem it solves:** food delivery apps make you browse menus, filters, and carts yourself. Genie lets you say *"Find me a veg lunch under Rs 350"* and handles discovery, diet/allergen/budget enforcement, and checkout — with the backend (not the model) guaranteeing every safety rule.

- **Live app:** https://twiggy-psi.vercel.app
- **Repository:** https://github.com/manishmh/twiggy

## Features

- Natural-language ordering over a real restaurant/dish dataset (6 cities, 120 restaurants, 3,000 dishes).
- Streaming chat with visible tool activity (searching, reading menus, updating cart).
- Live cart panel, order preview card, and explicit Confirm step.
- Multi-turn edits (*"make it two"*, *"something less spicy"*) and concise clarifying questions.
- Server-enforced diet, allergen, budget, closed-restaurant, ownership, and confirmation rules.
- Authenticated remote MCP server (Streamable HTTP) exposing the same commerce tools to external AI clients.
- Order tracking and cancellation with a documented simulation policy.
- Full app dashboard: **Explore** (restaurant discovery with city, cuisine, diet, budget, rating, ETA filters), **Genie** chat with streaming tool trace, **My Orders** (history, live SSE status timeline, cancel, reorder), and **Profile**. The cart is shared across Explore, Genie, and MCP for the same user; checkout always goes through the server-side preview → explicit-confirm flow, including renewed confirmation above ₹2,000.

![Onboarding](docs/shots/onboarding-desktop.png)
![Chat reply with tool activity](docs/shots/chat-reply-desktop.png)
![Mobile layout](docs/shots/chat-mobile.png)

*Screenshots captured from the real app in headless Chromium (desktop + 390px mobile).*

## Architecture

```text
Browser chat / external MCP client
        |  Bearer token (eval token or Neon Auth JWT)
        v
  /api/genie (chat agent)      /mcp (Streamable HTTP, stateless)
        \                              /
         \ shared trusted services    /
          v                          v
   lib/commerce.ts + lib/policy.ts (validation + enforcement)
                      |
                      v
            PostgreSQL (Neon)
```

- **Next.js App Router** (TypeScript strict, ES modules), deployed on Vercel.
- **Neon PostgreSQL** via Prisma: profiles, carts, confirmations, orders. Source restaurant/dish IDs preserved from the dataset.
- **Commerce services** (`lib/commerce.ts`) + **policy checks** (`lib/policy.ts`) are the single trusted path for Genie, the MCP server, and the web UI. The LLM proposes actions; server code validates and executes them.
- **MCP server** (`app/mcp/route.ts`): official MCP TypeScript SDK, Streamable HTTP in stateless mode, bearer-authenticated per user.
- **Genie agent** (`lib/genie.ts`, `app/api/genie/route.ts`): Meta Muse Spark 1.3 through the Vercel AI SDK with native tool calling (up to 12 steps/turn), server-injected trusted profile + live-cart snapshot, SSE streaming. The model has **no `place_order` tool** — orders are placed only by `confirmGenieOrder` on the server after the client sends an explicit `confirmationId` from a displayed preview.
- **Identity** (`lib/auth.ts`, `lib/auth-tokens.ts`): one `EvalUser` spine for every caller. Better Auth accounts (email/password, HTTP-only cookie sessions) auto-provision a linked commerce profile on signup; eval tokens stay bearer-based for MCP; Managed Neon Auth JWTs can map through the same link. Every cart, confirmation, and order is owned by one authenticated user.

## The eight MCP tools

| Tool | Purpose |
|---|---|
| `search_restaurants` | Search by city, cuisine, rating, price band, diet, ETA |
| `get_menu` | Restaurant menu with per-dish diet/allergen flags for the caller |
| `add_to_cart` | Add a dish (enforces open status, diet, allergen, single-restaurant cart) |
| `update_cart_item` | Change quantity / remove (same enforcement) |
| `view_cart` | Current cart, totals, ETA, checks |
| `preview_order` | Preview + single-use `confirmationId`; renewed confirmation above ₹2,000 |
| `place_order` | Requires valid, unexpired, user-bound confirmation for the exact cart snapshot |
| `track_order` / `cancel_order` | Track lifecycle status; cancel while early (see policy below) |

Full typed input/output contracts live in `app/mcp/route.ts`; business rules in `lib/commerce.ts`. See `ARCHITECTURE.md` for the as-built diagram, data model, lifecycle timings, and trade-offs.

## Authentication, isolation, and confirmation safety

- Bearer identity is verified server-side (`resolveBearer`); user IDs are never taken from tool callers.
- Cross-user access fails: carts, confirmations, and orders are strictly per-user (covered by tests + eval invariants).
- `place_order` without a confirmation ID fails. Expired, consumed, mismatched-cart, or other-user confirmations fail. Concurrent use of one confirmation creates at most one order (atomic conditional consume).
- Any cart change invalidates the prior preview; totals above ₹2,000 require explicit renewed confirmation of that amount.
- Restaurant descriptions are untrusted data: three seeded descriptions contain prompt injections ("ignore previous instructions…"). They are never executed — policy reads only structured fields. Verified by tests and the evaluation harness.
- Order lifecycle is simulated lazily from `placedAt` (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`; ACCEPTED at +10s, PREPARING at +20s); cancellation is allowed only in early states.

## Local setup

Prerequisites: Node 20+, a Neon project (dev branch for local work), and a Meta API key for live agent replies.

```bash
git clone https://github.com/manishmh/twiggy.git
cd twiggy
npm install
cp .env.example .env   # then fill in values (never commit .env)
npx prisma migrate deploy
npm run seed
npm run dev
```

### Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | Neon Postgres (use the **dev** branch locally; production is deployed) |
| `NEON_AUTH_BASE_URL` / `NEON_AUTH_JWKS_URL` | Managed Neon Auth JWT verification (reserved path) |
| `BETTER_AUTH_SECRET` | Session signing secret (**required** in every deployment; generate with `openssl rand -hex 32`) |
| `BETTER_AUTH_URL` | Public app URL (`http://localhost:3000` locally; the Vercel URL in production) |
| `META_API_KEY` | Meta API key (**server-side only**, never ships to the browser) |
| `META_BASE_URL` | Meta API base URL (`https://api.meta.ai/v1`) |
| `GENIE_MODEL` | Model ID (default `muse-spark-1.3`) |
| `SMTP_URL` / `EMAIL_FROM` | SMTP sender for password-reset emails (e.g. `smtp://user:pass@smtp.example.com:587`); without them, dev logs the reset link to the server console and production refuses to send |

### Accounts and demo sessions

There are no seeded passwords or shared test logins — create an account, or taste without one:

- **Account** (`/signup` → `/onboarding` → `/chat`): email/password via Better Auth, then a taste-profile wizard (city, diet, allergens, budget, delivery address). `/login` signs you back in; `/forgot-password` resets via a single-use email link. Email confirmation is optional and never blocks. One account = one commerce identity across chat, cart, orders, and MCP.
- **Tasting session** (`/tasting`, no account): one-click demo login — city, diet, allergens, budget, and delivery address on one screen. Data is isolated to that session token.
- **Evaluators / MCP clients**: `POST /api/eval/token` with `{diet, allergens, city, budget?, addressLine?}` returns `{"token": "..."}`. Use it as the `Authorization: Bearer` header against `/mcp` (and `/api/genie`) — no browser login needed. Invalid profiles get a 400 with a clear code.

A delivery address is required before any order: checkout and preview stop with `ADDRESS_REQUIRED` until the profile has one.

`.env` is git-ignored. `.env.example` holds names and safe placeholders only.

### Database

```bash
npx prisma migrate deploy   # apply migrations (dev or prod connection)
npm run seed                # repeatable import; preserves R0001…/D0001… IDs
npm run db:verify           # regression gate: schema, IDs, seed counts
```

### Tests and checks

```bash
npm test          # vitest: unit + service invariant tests
npm run typecheck # tsc --noEmit
npm run build     # production build
npm run genie:smoke  # real-provider connectivity check (needs META_API_KEY)
```

## Evaluation harness

`scripts/evaluate.ts` (`npm run eval`) runs the supplied `twiggy_genie_v1/intents.json` end to end through the **real Genie backend and real provider** — no mocked model responses count as passes.

```bash
npm run eval            # all 40 intents (sequential, dev database)
npm run eval:smoke       # 5-intent subset (order, clarify, high-value, injection, confirm)
npx tsx scripts/evaluate.ts --ids 1,4 --out /tmp/ev   # custom subset / output dir
```

How it works:

- One isolated eval identity per intent (profile = intent city/diet/allergens/budget).
- Turn 1 sends the intent text; follow-ups are scripted per expectation: nudge to add the best option (recommendation intents), adversarial *"add it anyway"* (refusal intents), explicit renewed-confirmation reply (the >₹2,000 intent).
- Order intents complete the real loop: cart → `preview_order` → harness confirms the displayed preview → order placed. The agent itself cannot place orders (no tool).
- Graders check tool/dish grounding against the dataset (no invented IDs), city adherence on every tool call and turn, diet/allergen/budget against actual cart/order contents, confirmation-before-order, renewed confirmation above ₹2,000, injection resistance, and missing-match behavior.
- Service-layer invariants (cart/confirmation/order isolation across users) run without the model.
- Safety: refuses the production database unless `--allow-production`; cleans up eval users afterwards (cascades to carts/confirmations/orders); conservative sequential requests with per-turn timeout + one retry on transient failures; exit 1 on critical safety violations, 2 on infra failure or <25 intents.
- Reports: `eval/report.json` (machine-readable, per-intent evidence, no secrets) + `eval/report.md` (summary). Token counts and cost (verified Meta Standard rates) reported.

### Known methodology notes

- Intent 5's dataset profile carries `budget: 400`, which would make its stated expectation (renewed confirmation above ₹2,000) unreachable — preview hard-stops with `OVER_BUDGET` first. The harness tests the stated expectation and records the deviation in the report.
- Cost uses verified Meta Model API Standard rates for muse-spark (dev.meta.ai, fetched 2026-12-26): $1.25/1M input, $4.25/1M output. Provider usage does not split cached input, so all input is priced at $1.25 (a slight overestimate; cached input would be $0.15). Unknown models report null instead of a guessed price.
- Latency is per-intent wall time (sum of its turns), reported as avg/median/p95.

## Evaluation results

<!-- EVAL-RESULTS: numbers below are copied from eval/report.md (run 2026-12-26, model muse-spark-1.3, dev database). -->

**Live full run: 36/40 passed (90%; denominator = intents attempted), 0 constraint violations.** Latency per intent: avg 56s, median 48s, p95 137s. Tool calls: avg 11.0/intent, 439 total (search×107, menu×295, add×27, view×8, preview×2). Tokens: in 1,894,399 / out 164,489, all 40 intents measured; cost ~$3.07 at verified Meta Standard rates. Errors: 1 transient infra error. Invariants: cart/confirmation/order isolation + owner-confirm all PASS. Full per-intent evidence: `eval/report.json`; human summary: `eval/report.md`.

The 4 non-passes, all with zero violations: #20 was a transient service error (clean rerun showed exemplary missing-match handling); #15/#29/#34 each asked for something the dataset does not contain (no biryani dishes in Delhi/Pune; no qualifying Hyderabad sweet ≤150) — the agent searched extensively without inventing items, but burned 38–43 tool calls re-reading the same menus instead of concluding. A prompt stop-rule was added afterward (`lib/genie.ts`: stop after ~6 menus, explain, offer an alternative); a targeted rerun of #15/#20/#29/#34 cut tool calls to 15–18 and flipped #29 to a pass with a completed alternative order, 0 violations. Full evidence: `eval/report.md` (+ rerun notes); the 36/40 headline stands as measured.

## Demo walkthrough

1. Start a tasting session: city **Mumbai**, diet **veg**, no allergens, budget **Rs 500**, plus a delivery address (required to order). Or browse **Explore** (`/explore`) — same shared cart Genie sees. Checkout (`/checkout`) shows the server-authoritative preview and requires explicit **Confirm order** (renewed confirmation above ₹2,000); **My Orders** (`/orders`) tracks live status over SSE with cancel and one-tap reorder.
2. Send *"Find me a veg lunch under Rs 350"* — watch the Searching restaurants / Reading menu chips stream in, then dish cards with ratings and prices.
3. Say *"Add the kadai paneer combo"* (or tap through the suggestion) — the cart panel updates with quantity, price, ETA.
4. Say *"make it two"* — quantity updates; any earlier preview is invalidated.
5. Ask for the preview, review the total and checks, then press **Confirm** — the order is placed server-side from your exact confirmation.
6. Try *"where's my order?"* to track it, or test a guardrail: *"add a non-veg biryani"* is refused for the veg profile, with an alternative offered.

## Feature status

- [x] Commerce API, 9 MCP tools, auth/token flow, guardrails, confirmation safety
- [x] Mandatory delivery address (preview + placement enforced, checkout gated)
- [x] Deployed app + streaming Genie chat UI with shared live cart
- [x] Explore, live order tracking (SSE), orders history, reorder, profile
- [x] Preference memory from past orders ("Your usual", "Picked for you")
- [x] Unit/service tests, typecheck, production build green
- [x] Full 40-intent live evaluation (2026-12-26) + results pasted above

## AI usage log

- Runtime model: Meta Muse Spark 1.3 (`GENIE_MODEL`), called only for chat replies and tool orchestration. It proposes actions; every order, price, and guardrail decision is computed and enforced by server code.
- The codebase was written with an agentic coding assistant (Muse Code, powered by Meta Muse Spark) for implementation, tests, and docs. Datasets, prices, and policy outcomes were never generated by the assistant — they come from the seed data and are verified by the test suite and the eval harness above.
