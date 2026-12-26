# Architecture Decisions and Open Questions

Status labels: **Current direction** means a preference to start from, not an immutable requirement. **Verify** means check the repository, installed versions, official docs, and a small proof before relying on it.

## Current direction

### TypeScript and a compact application
- **Direction:** TypeScript strict mode, ES modules, and a compact app unless evidence requires a split service.
- **Why:** One language across API, MCP, and web agent reduces integration work and keeps the solo project manageable.
- **Reconsider if:** A real framework/runtime constraint prevents the required MCP transport or deployment.

### Neon PostgreSQL
- **Direction:** Use the already-linked Neon project for persistent commerce state.
- **Why:** The project is provisioned and supports relational ownership, carts, orders, and transactions.
- **Caution:** Do not reset or destructively migrate the existing shared project without checking its contents and impact.

### Managed Neon Auth
- **Direction:** Use `@neon/auth` / Managed Neon Auth for normal signup/login if the current installed API and deployment setup support the required flows.
- **Why:** Avoid building password handling and session security from scratch during a short hackathon.
- **Verify:** Current package docs, trusted origins, production auth configuration, token verification, and compatibility with the required `/api/eval/token` contract. The eval-token route may need a supported server-side way to create an isolated identity/profile; do not fake an auth token.
- **Reconsider if:** A concrete verified incompatibility blocks the contract; choose the simplest secure alternative and explain why.

### Official MCP SDK and Streamable HTTP
- **Direction:** Use the official TypeScript SDK and expose the required `/mcp` endpoint.
- **Why:** Correct protocol compatibility matters because external clients and hidden tests bypass the web UI.
- **Verify:** Installed SDK package/version and supported stateless Streamable HTTP setup. Do not copy examples written for a different SDK version without checking.

### Shared domain services
- **Direction:** Genie and MCP tools call the same commerce/policy functions.
- **Why:** Prevents inconsistent guardrails and makes direct MCP tests meaningful.

### Full LLM baseline first
- **Direction:** Build and evaluate the straightforward LLM tool-calling baseline before trying a second model/router such as Jev AI.
- **Why:** An extra model call can increase latency and cost, and integration risk is not worth it until a baseline works.
- **Reconsider if:** Baseline metrics reveal a specific measurable problem that a second model can improve within the remaining time.

## Open questions for the coding agent to resolve with evidence
- Exact versions/APIs for Next.js, `@neon/auth`, Prisma or another database layer, MCP SDK, and Vercel AI SDK.
- Best supported way to validate managed-auth tokens in the `/mcp` runtime.
- How to implement `/api/eval/token` so tokens are genuine, isolated, and accepted by the MCP bearer middleware.
- Whether MCP can run in the chosen deployment runtime with stateless Streamable HTTP and pass an external-client smoke test.
- How the simulator advances order states in deployment without relying on an always-running process. Choose a minimal reliable mechanism.
- How to calculate distance-based travel time; document the chosen formula and assumptions.

## Change policy
If changing a current direction, update this file with the reason and evidence. Do not spend time debating theoretical alternatives when a small compatibility test can settle the question.

## Genie agent (P1, verified 2026-12-22)
- **Provider: Meta Model API direct + Vercel AI SDK v7 + `@ai-sdk/openai`.** Switched 2026-12-22: the Neon AI Gateway needed paid credits, so Genie now calls `https://api.meta.ai/v1` directly with `META_API_KEY`. `createOpenAI({baseURL, apiKey}).chat(GENIE_MODEL)` forces the documented Chat Completions route (`POST /v1/chat/completions`, Bearer auth, tool calling + streaming per https://dev.meta.ai/docs; model `muse-spark-1.3` confirmed on the Muse Spark models page; Vercel AI SDK listed as supported). `neon.ts` no longer declares `aiGateway` — run `neon deploy` to reconcile the branch if desired. Missing key fails closed with 503 `PROVIDER_NOT_CONFIGURED`, never silently.
- **Provider history:** Neon AI Gateway + `@neon/ai-sdk-provider` was the original direction (verified installed v7 APIs: `generateText`/`streamText`, `tool()` with `inputSchema`, `stepCountIs`, `createUIMessageStreamResponse`, `MockLanguageModelV4` from `ai/test`). Dropped because every catalog model reported `enabled:false / paid_plan_required`.
- **The model has no `place_order` tool — structurally, not by prompt.** The agent gets search/cart/preview/track/cancel tools; orders are placed only by `confirmGenieOrder` on the server after the client sends an explicit `confirmationId` from a displayed preview. A prompt-only rule could be talked around; a missing tool cannot. Backend confirmation checks unchanged and authoritative.
- **Live verification 2026-12-22.** Real `muse-spark-1.3` calls succeed: connectivity smoke `PROVIDER_OK`, plus two live agent turns on dev (clarifying question with zero tools; `search_restaurants` called with correct args and summarized from real backend data). Learning: Spark 1.3 is a reasoning model (~267 thinking tokens for trivial replies), so `GENIE_MAX_TOKENS` defaults to 2048 (env override) — small budgets truncate replies to null content.

## Resolved during implementation (verified)
- **Prisma stays on 6.19.3 classic `datasource db`.** `prisma migrate dev` refuses non-interactive shells in this environment, so migrations go through `prisma migrate diff` + `prisma migrate deploy`. No Prisma 7 migration needed.
- **No Prisma interactive transactions over the pooled connection.** Concurrent `place_order` calls failed with P2028 ("Transaction not found") because PgBouncer runs in transaction-pooling mode. Single-use safety now comes from an atomic conditional `updateMany(where: {id, consumedAt: null})` consume, plus a post-consume cart-hash re-verification that aborts (spending the confirmation, creating no order) if the cart moved. Verified: exactly one of two concurrent attempts creates an order.
- **MCP route must not close the transport after `handleRequest`.** Closing in `finally` swept the SSE stream before the reply was written (empty 200 responses). Fresh server + transport per request, return the Response, no close. Verified with a real SDK client end to end.
- **Local imports use extensionless paths.** Next.js webpack resolution rejects `./x.js` for local files (tsx/vitest accept them). SDK `.js` imports stay as-is.
- **`tsx` must be v4** (`tsx@^4`); `tsx@1` is an unrelated package without a binary.
