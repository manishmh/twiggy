# Implementation Plan

Keep this document current. It is a priority guide, not a requirement to follow steps mechanically. If the repository already contains working pieces, verify them and skip redundant work.

## Phase 0 — Repository and environment sanity
- [x] Inspect repository structure, git status, package scripts, and existing implementation. (Fresh repo: no commits yet; only Neon init + docs + new app files, all untracked.)
- [x] Ensure `.env`, `.env.local`, and secret-bearing files are ignored; keep only placeholders in `.env.example`. (Added `.env`, `.env.local`, `.env*.local` to `.gitignore`; verified `.env` names match `.env.example`; `git status` no longer shows `.env`. To be re-audited before commit.)
- [x] Check database connection and auth configuration without printing secrets. (Pooled `DATABASE_URL` connects; production branch had zero tables; dev branch `br-wandering-waterfall-birdf655` created for iteration. Neon Auth status: provider `better_auth` already enabled on production.)
- [x] Verify current package APIs and deployment constraints; avoid setup work unrelated to an actual blocker. (Verified: MCP SDK 1.32.3 stateless `WebStandardStreamableHTTPServerTransport`, incl. per-request instance rule; Next 16.5.3 `proxy.ts` convention; Managed Neon Auth via `createNeonAuth`; Prisma pinned to 6.19.3 classic `datasource db` because `migrate dev` refuses non-interactive shells — migrations use `migrate diff` + `migrate deploy`.)

## Phase 1 — Data and trusted commerce core (P0)
- [x] Inspect actual dataset structures and edge cases. (120 restaurants / 3000 dishes / 40 intents; veg_types veg,egg,nonveg; 768 jain-friendly; 7 allergens; 6 cities; 9 closed; no dup IDs; prices ₹92–706.)
- [x] Design schema with source IDs preserved; seed 120 restaurants and 3,000 dishes repeatably. (Upsert seed; dev branch at 120/2400 and counting at last check — rerun `scripts/db-inspect.ts` on dev to confirm 120/3000.)
- [x] Implement shared server-side policy checks for identity, diet, allergens, open restaurants, budget, and ownership. (`lib/policy.ts`, pure + unit-tested.)
- [x] Implement restaurant search, menu lookup, distance-based ETA, carts, and order persistence. (`lib/commerce.ts`, `lib/geo.ts`; city-fallback ETA documented.)
- [x] Implement preview IDs tied to user and exact cart snapshot, expiry, single-use atomic consumption, and re-confirmation above ₹2,000. (15-min TTL, sha256 cart hash, `updateMany consumedAt:null` single-winner consume, explicit `acceptHighValue` gate.)
- [x] Add focused unit/integration tests, especially negative and adversarial cases. (11 pure unit tests + 12 service invariants pass on dev; `npm run test`, `typecheck`, `next build` green; real SDK-client smoke `scripts/mcp-smoke.ts` passes: 400/401/token/MCP full order flow.)
- [x] Seed verified: dev branch holds exactly 120 restaurants / 3000 dishes after repeatable upsert run. Production branch still untouched (empty) — migrate + seed it during deploy phase.

## Phase 2 — Auth, MCP contract, and deployment proof (P0)
- [ ] Implement normal signup/login/profile using the verified auth approach. (Spine ready: `managedSub` link column + JWT verification in `resolveBearer`; UI not built. Identity review 2026-12-21: single-`EvalUser` spine verified sufficient — a managed-linked row owns the full lifecycle and is isolated from eval users, see `tests/identity.test.ts`. Only provisioning UI/endpoint remains.)
- [x] Implement `POST /api/eval/token` with the exact challenge contract. (Returns `{"token"}`; rejects invalid profiles with 400; smoke-tested.)
- [x] Implement all eight MCP tools with typed schemas and per-user bearer authentication. (8 required + `update_cart_item`/`clear_cart` helpers; zod input+output schemas; smoke-tested.)
- [x] Expose `/mcp` over Streamable HTTP and verify it using a real MCP client or MCP Inspector where possible. (Stateless `WebStandardStreamableHTTPServerTransport`, verified with a real SDK client: list, search→menu→cart→preview→place→track→cancel.)
- [x] Prove the deployment can handle the MCP endpoint and token flow early; resolve blockers before building extensive UI. (Fixed 2026-12-21: production `public` schema was empty — Vercel build never ran `migrate deploy`. Root cause, not code. Applied both migrations + repeatable seed to production; verified live token issue, MCP initialize, tools/list, and `search_restaurants` on the deployed URL. Regression gate: `npm run db:verify`.)

## Phase 3 — Order lifecycle and Genie (P1)
- [ ] Implement status progression and track/cancel policies.
- [ ] Build the streaming chat agent on the same MCP tools.
- [ ] Show visible tool activity and a live cart/preview.
- [ ] Support multi-turn edits and one concise clarifying question when needed.
- [ ] Require explicit user confirmation before placement and repeat confirmation when the total exceeds ₹2,000.
- [ ] Test browser-facing flows with Lightpanda MCP if accessible to the coding agent; otherwise report the limitation and use available alternatives.

## Phase 4 — Evaluation, release, and walkthrough (P1)
- [ ] Run at least 25 sample intents end to end.
- [ ] Report success, constraint violations, average tool calls, latency, and measurable cost honestly.
- [ ] Fix high-impact failures and rerun affected tests/evals.
- [ ] Update README with setup, environment variables, seed/test commands, eval-token instructions, MCP client setup, architecture, deployment link, and results.
- [ ] Run tests, lint, typecheck, and production build as available; record exact outcomes.
- [ ] Deploy, test the live app and remote MCP endpoint, and verify public repository contents do not contain secrets.
- [ ] Prepare a concise walkthrough explaining architecture, confirmation safety, agent ask-vs-act behavior, and one evaluation failure plus its fix.

## Out of scope until core is verified
Voice, Hinglish, group orders, weather/time-based recommendations, preference memory, extra model routers, and cosmetic polish. Only add a bonus if all required paths are already working and there is enough time to test it.

## Session handoff template
- Completed:
- Files/DB changes:
- Checks actually run and results:
- Known gaps/blockers:
- Next highest-value task:
