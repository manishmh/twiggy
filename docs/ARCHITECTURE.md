# Architecture — Working Design

This is a working design, not a command to preserve a bad choice. Inspect the repository and current official documentation before committing to package APIs. Prefer the smallest architecture that meets the contract reliably and can be deployed within the hackathon deadline.

## Intended shape

```text
Browser / Genie chat                 External MCP client
        |                                     |
        | authenticated app requests          | Bearer token
        v                                     v
  Genie agent / chat route  ------------>  MCP endpoint (/mcp)
                    \\                       /
                     \\ shared domain services
                      v
                Commerce / policy layer
                         |
                         v
                 PostgreSQL (Neon)
```

Genie and the MCP server should call the same trusted business/domain services. The LLM proposes actions; ordinary application code validates and executes them. Do not duplicate security rules in prompts.

## Current stack direction
- TypeScript with strict checking and ES modules.
- Next.js App Router unless repository inspection shows a concrete reason to separate services.
- Neon PostgreSQL for persistent commerce data.
- Managed Neon Auth (`@neon/auth`) is the current auth direction; verify actual package/API compatibility and supported deployment flow before implementation. Avoid creating a second independent Better Auth deployment unless a verified blocker requires changing direction.
- Official MCP TypeScript SDK with Streamable HTTP at `/mcp`.
- Vercel AI SDK for Genie model/tool orchestration and streaming, if compatible with the selected model provider and MCP SDK.
- Use the existing Meta Muse Spark model/API configuration already set up for this project unless there is a measured reason to change it.

## Stateless MCP
Prefer stateless Streamable HTTP if supported by the chosen SDK/runtime and compatible with real MCP clients. Stateless means the MCP protocol server does not rely on sticky, in-memory session state between requests. It does **not** mean the product has no state: profiles, carts, orders, confirmations, and simulator state remain in PostgreSQL. Genie conversation state can be handled separately by its chat layer. If stateless mode causes a compatibility problem, document the evidence and choose the simplest compliant transport implementation.

## Data model concepts
Use the minimum schema that cleanly supports:
- Auth identity and user profile/preferences.
- Restaurant and dish catalog with source IDs preserved.
- User-owned cart and cart items.
- Orders and immutable order items/snapshots.
- Preview/confirmation records bound to user, cart snapshot/hash, expiry, and consumed state.
- Any small amount of state needed for order simulation or evaluation.

Choose appropriate constraints, indexes, numeric money representation, and transaction boundaries. Avoid storing derived data that can be safely calculated unless measurement justifies it. Decide whether the auth provider owns identity tables; do not duplicate its managed tables unnecessarily.

## Trusted execution boundary
All critical mutations should flow through server-side domain functions that:
1. Validate input and authenticated identity.
2. Load profile, cart, menu items, restaurant state, and current prices from the database.
3. Enforce diet/allergen/budget/open-status and ownership rules.
4. Perform atomic writes/transactions where races matter.
5. Return typed, non-sensitive results.

Never trust the LLM, client-supplied prices/totals/user IDs, or descriptive text from seed data for security decisions.

## Order confirmation design
`preview_order` calculates a preview from current server-side data and the exact current cart. Store a cryptographically unpredictable confirmation ID (or an equivalently unguessable opaque token) with user ID, cart snapshot hash/version, calculated total, creation/expiry timestamps, and consumed status. `place_order` verifies ownership, expiry, not-consumed status, unchanged cart snapshot, current constraints, and required confirmation; then atomically consumes the confirmation and creates the order. Handle concurrent attempts so only one can succeed. Never rely on a model-generated boolean such as `confirmed: true` as proof of confirmation.

If cart contents, quantities, prices, or relevant profile constraints change, require a new preview. If total exceeds ₹2,000, require explicit renewed confirmation for that amount.

## Authentication
- **One identity spine.** Every caller — eval-token users, Better Auth accounts, and (reserved) Managed Neon Auth JWTs — resolves to one `EvalUser` id. Commerce, carts, orders, confirmations, and MCP authorization only ever see that id. No second user system exists.
- **Accounts (Better Auth).** Email/password signup and login go through Better Auth 1.7 (`lib/auth.ts`, Prisma adapter on Neon, scrypt-hashed credentials in its own tables). A `databaseHooks.user.create.after` hook provisions the linked `EvalUser` (`managedSub` = Better Auth user id, default profile), so a brand-new account can order immediately. Sessions are HTTP-only cookies; `/api/genie`, `/api/cart`, and `/api/profile` accept them via `resolveAppUser`, which maps the session to the `EvalUser`. Logout revokes the server session.
- **Eval tokens.** `/api/eval/token` is the dedicated challenge contract: it creates a fresh isolated user/profile and returns `{"token"}`. The opaque bearer token (sha256-hashed at rest, revocable) is accepted by `/mcp` (bearer-only), `/api/genie`, `/api/cart`, and `/api/profile`. The contract is unchanged and covered by tests.
- **Managed Neon Auth JWTs** (if ever enabled) map through the same `managedSub` link; `verifyManagedJwt` validates against the JWKS URL. No provisioning UI exists for that path yet.
- **Profiles.** Delivery address, diet, allergens, and budget live on `EvalUser` and are readable/writable only by the owning user (`GET`/`PATCH /api/profile`, same validation as token issuance). Changing profile never touches another user's data.
- Validate bearer tokens server-side and derive the user identity from verified claims. Do not treat the existence of a token string as proof of identity.
- Keep `.env` and provider secrets private. Use `.env.example` only for variable names and safe placeholders. `BETTER_AUTH_SECRET` (session signing) must be set in every deployment; all auth cookies are `httpOnly` + `secure` in production.

## Deployment shape
Prefer one deployable app/service initially if it meets the remote MCP transport and runtime requirements. Avoid adding separate deployments, queues, Redis, or background infrastructure unless needed. The order simulator can be a simple documented mechanism that advances states reliably; it must not imply real delivery integrations.
