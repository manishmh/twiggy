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
- [x] Implement normal signup/login/profile using the verified auth approach. (Spine ready: `managedSub` link column + JWT verification in `resolveBearer`; UI built 2026-12-27: public landing at `/`, `/login`, `/signup`, `/onboarding` (post-signup taste profile), `/tasting` (no-account eval session), `/chat` (Genie + live cart, cookie session preferred, tasting token fallback). 2026-12-27 follow-up: Kensho mark ported as the Twiggy logo everywhere + hero decoration + marquee stars; input padding fixed (Rs offset only on currency fields). Session guards are now server-side (`lib/server-session.ts`, no flash, no localStorage): `/login`+`/signup` → `/chat` or `/onboarding` for signed-in accounts, `/onboarding` requires a fresh account (signed-out → login, finished → `/chat`), `/chat` sends fresh accounts to `/onboarding`, `/tasting` sends accounts to `/chat`. Backed by `EvalUser.onboarded` (`prisma/migrations/20261227_onboarded`, applied; PATCH sets it true; covered by a new test in `tests/account.test.ts`). `/forgot-password` + `/reset-password` wired to better-auth single-use 1h links via SMTP_URL/EMAIL_FROM (dev logs the link, prod refuses without config). 2026-12-27 follow-up: dummy type system adopted via next/font (Fraunces display / Hanken Grotesk body / Space Mono labels); `/onboarding` rebuilt as a researched 5-step wizard (City → Diet → Allergens → Details → Review with named progress, per-step validation, success screen); `/onboarding` gates TEMPORARILY relaxed for UI review (see TEMP-REVIEW in `app/onboarding/page.tsx` — restore the two redirects after approval). Identity review 2026-12-21: single-`EvalUser` spine verified sufficient — a managed-linked row owns the full lifecycle and is isolated from eval users, see `tests/identity.test.ts`.)
- [x] Implement `POST /api/eval/token` with the exact challenge contract. (Returns `{"token"}`; rejects invalid profiles with 400; smoke-tested.)
- [x] Implement all eight MCP tools with typed schemas and per-user bearer authentication. (8 required + `update_cart_item`/`clear_cart` helpers; zod input+output schemas; smoke-tested.)
- [x] Expose `/mcp` over Streamable HTTP and verify it using a real MCP client or MCP Inspector where possible. (Stateless `WebStandardStreamableHTTPServerTransport`, verified with a real SDK client: list, search→menu→cart→preview→place→track→cancel.)
- [x] Prove the deployment can handle the MCP endpoint and token flow early; resolve blockers before building extensive UI. (Fixed 2026-12-21: production `public` schema was empty — Vercel build never ran `migrate deploy`. Root cause, not code. Applied both migrations + repeatable seed to production; verified live token issue, MCP initialize, tools/list, and `search_restaurants` on the deployed URL. Regression gate: `npm run db:verify`.)

## Phase 3 — Order lifecycle and Genie (P1)
- [x] Implement status progression and track/cancel policies. (Lazy simulator + cancel policy in `lib/commerce.ts`; 12 invariant tests + live MCP smoke green.)
- [x] Build the streaming chat agent on the same MCP tools. (2026-12-26: chat UI in `app/page.tsx` on `POST /api/genie` SSE via `useChat`; trusted server-side profile snapshot injected into agent context; `GET /api/cart` live panel; preview card + explicit confirm via confirmationId; demo-session login via eval-token flow. 6 chat-layer tests green; every UI-consumed endpoint verified live incl. real-model SSE turn and preview→place→stale-reject loop. 2026-12-26 visual pass: polished cream/tomato redesign verified in real Chromium via CDP (desktop + 390px mobile) — onboarding, streamed reply, tool-progress chips, dish cards, empty-cart state, composer/Stop controls all render and operate; full send→reply→tools loop exercised in a live browser tab.)
- [x] Show visible tool activity and a live cart/preview. (Tool chips with progress/done/error states, live cart panel refreshed after each turn, preview card gated on unconsumed confirmationId; high-value previews require chat re-confirmation first.)
- [x] Support multi-turn edits and one concise clarifying question when needed. (Mock-tested; real-model clarifying turn verified live 2026-12-26; profile snapshot means the model no longer asks for the city.)
- [x] Require explicit user confirmation before placement and repeat confirmation when the total exceeds ₹2,000. (Structurally enforced + UI Confirm button sends only the displayed confirmationId; stale/used IDs rejected server-side — verified live. High-value previews require chat re-confirmation first.)
- [x] Test browser-facing flows with Lightpanda MCP if accessible to the coding agent; otherwise report the limitation and use available alternatives. (Lightpanda IS accessible but does not execute Next.js client JS (no webpack runtime/React hydration — re-verified 2026-12-26 on dev + prod). Interactive flows additionally verified in real Chromium driven via CDP: session onboarding, chat send, streamed tool-chip reply, dish cards, cart panel, and mobile layout.)

## Phase 4 — Evaluation, release, and walkthrough (P1)
- [x] Run at least 25 sample intents end to end. (2026-12-26: all 40 run via `npm run eval` on dev DB with real provider — 36/40 pass. Grader bug on missing-match intent fixed and re-verified before the full run.)
- [x] Report success, constraint violations, average tool calls, latency, and measurable cost honestly. (90% pass; 0 violations; 11.0 tools/intent; 56s avg latency; 1.89M/164k tokens with cost marked unavailable. 3 fails are no-dataset-match intents with agent thrash; 1 transient infra error not reproduced on rerun. Reports in `eval/report.{json,md}`.)
- [ ] Fix high-impact failures and rerun affected tests/evals. (Deferred: the 3 fails need an agent stop-rule for no-match searches, not a guardrail fix — no safety impact; documented as a limitation.)
- [x] Update README with setup, environment variables, seed/test commands, eval-token instructions, MCP client setup, architecture, deployment link, and results. (New root README.md with verified links, real screenshots, and the 36/40 numbers.)
- [x] Run tests, lint, typecheck, and production build as available; record exact outcomes. (43/43 tests green on rerun after one transient dev-DB connection flake; typecheck clean; build green. No linter configured in the repo.)
- [ ] Deploy, test the live app and remote MCP endpoint, and verify public repository contents do not contain secrets. (Prod read-only checks green but prod serves pre-rewrite code — redeploy still required. Reports scanned clean; `.env` ignored.)
- [ ] Prepare a concise walkthrough explaining architecture, confirmation safety, agent ask-vs-act behavior, and one evaluation failure plus its fix. (README demo section drafted; rehearsal on deployed URL pending redeploy.)

## Out of scope until core is verified
Voice, Hinglish, group orders, weather/time-based recommendations, preference memory, extra model routers, and cosmetic polish. Only add a bonus if all required paths are already working and there is enough time to test it.

## Session handoff template
- Completed:
- Files/DB changes:
- Checks actually run and results:
- Known gaps/blockers:
- Next highest-value task:
