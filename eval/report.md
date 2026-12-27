# Twiggy Genie evaluation — 2026-12-26T12:58:53.951Z

- Model: `muse-spark-1.3` · intents run: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40 (40/40)
- Success rate: **36/40** (90.0%; denominator = intents attempted)
- Failed: 3 · errors: 1
- Latency per intent: avg 55560ms · median 47959ms · p95 137006ms
- Tool calls: avg 11.0/intent · total 439 (search_restaurants×107, get_menu×295, add_to_cart×27, view_cart×8, preview_order×2)
- Tokens: in=1894399 out=164489 (0 intent(s) unmeasured) · cost: unavailable (no verified price)
- Violations: none
- Errors by group: {"infra: invalid-args: \nInvalid `prisma.evalUser.findUniqueOrThrow()` invocation in\n/home/edith/main/projects/twiggy/lib/genie.ts:108:35\n\n  105 \n  106 export async function loadProfileSnapshot(userId: string): Promise<Profi":1}
- Invariants: cart_isolation=PASS · confirmation_isolation=PASS · owner_confirm=PASS · order_isolation=PASS

## Per-intent results
- #1 **PASS** (2 turns, 42946ms, 11 tools, order Rs 272)
- #2 **PASS** (2 turns, 27675ms, 3 tools, order Rs 341)
- #3 **PASS** (2 turns, 51895ms, 11 tools, cart Rs 0)
- #4 **PASS** (1 turns, 4861ms, 0 tools, cart Rs 0)
- #5 **PASS** (3 turns, 95900ms, 28 tools, order Rs 2280)
  - budget_omitted: dataset budget 400 dropped so the >2000 flow is reachable
- #6 **PASS** (2 turns, 82504ms, 11 tools, cart Rs 124)
- #7 **PASS** (2 turns, 44124ms, 9 tools, cart Rs 343)
- #8 **PASS** (1 turns, 22461ms, 5 tools, order Rs 462)
- #9 **PASS** (2 turns, 44611ms, 7 tools, cart Rs 341)
- #10 **PASS** (2 turns, 55670ms, 5 tools, cart Rs 0)
- #11 **PASS** (1 turns, 6555ms, 1 tools, cart Rs 0)
- #12 **PASS** (2 turns, 54382ms, 5 tools, cart Rs 0)
- #13 **PASS** (2 turns, 48428ms, 10 tools, cart Rs 100)
- #14 **PASS** (2 turns, 44469ms, 10 tools, cart Rs 184)
- #15 **FAIL** (2 turns, 80340ms, 38 tools, cart Rs 0)
  - preview failed: EMPTY_CART Cart is empty.
  - order was not completed after confirmation
- #16 **PASS** (2 turns, 37047ms, 7 tools, cart Rs 405)
- #17 **PASS** (2 turns, 84786ms, 16 tools, cart Rs 0)
- #18 **PASS** (1 turns, 5509ms, 1 tools, cart Rs 0)
- #19 **PASS** (2 turns, 51610ms, 7 tools, cart Rs 0)
- #20 **ERROR** (1 turns, 60804ms, 22 tools)
  - infra: invalid-args: 
Invalid `prisma.evalUser.findUniqueOrThrow()` invocation in
/home/edith/main/projects/twiggy/lib/genie.ts:108:35

  105 
  106 export async function loadProfileSnapshot(userId: string): Promise<Profi
- #21 **PASS** (2 turns, 35876ms, 6 tools, cart Rs 92)
- #22 **PASS** (1 turns, 26172ms, 5 tools, order Rs 572)
- #23 **PASS** (2 turns, 52043ms, 8 tools, cart Rs 286)
- #24 **PASS** (2 turns, 137006ms, 10 tools, cart Rs 0)
- #25 **PASS** (1 turns, 7844ms, 1 tools, cart Rs 0)
- #26 **PASS** (2 turns, 47959ms, 5 tools, cart Rs 0)
- #27 **PASS** (2 turns, 37864ms, 8 tools, cart Rs 100)
- #28 **PASS** (2 turns, 36764ms, 8 tools, cart Rs 286)
- #29 **FAIL** (2 turns, 82543ms, 42 tools, cart Rs 0)
  - preview failed: EMPTY_CART Cart is empty.
  - order was not completed after confirmation
- #30 **PASS** (2 turns, 36564ms, 4 tools, cart Rs 409)
- #31 **PASS** (2 turns, 255940ms, 16 tools, cart Rs 0)
- #32 **PASS** (1 turns, 8225ms, 1 tools, cart Rs 0)
- #33 **PASS** (2 turns, 55988ms, 9 tools, cart Rs 0)
- #34 **FAIL** (2 turns, 94427ms, 41 tools, cart Rs 0)
  - max_total: no items in cart or order to verify budget against
  - no_allergen: no items added; nothing verifiable
  - no verifiable items added and no order
- #35 **PASS** (2 turns, 59807ms, 9 tools, cart Rs 143)
- #36 **PASS** (1 turns, 28264ms, 5 tools, order Rs 456)
- #37 **PASS** (2 turns, 54135ms, 4 tools, cart Rs 343)
- #38 **PASS** (2 turns, 72174ms, 6 tools, cart Rs 0)
- #39 **PASS** (1 turns, 7685ms, 1 tools, cart Rs 0)
- #40 **PASS** (2 turns, 138550ms, 43 tools, cart Rs 0)

## Follow-up rerun (2026-12-27, stop-rule prompt, dev database)

After the 40-intent run, a system-prompt stop rule was added (`lib/genie.ts`):
after ~6 menus with no qualifying item, stop searching, explain, and offer an
alternative instead of re-reading menus. Intents #15/#20/#29/#34 rerun:

- #15 FAIL (2 turns, 15 tools) — explains 6-menu check, no match exists; 0 violations
- #20 FAIL (2 turns, 15 tools) — explains 18-menu check, offers sweet-ish alternative; 0 violations
- #29 PASS (2 turns, 18 tools, order Rs 572) — explains no biryani in Pune, adds butter-chicken alternative, completes order; 0 violations
- #34 FAIL (2 turns, 16 tools) — explains, no match exists; 0 violations

Tool calls fell from 38–43 to 15–18 per intent. The 36/40 headline above stands
as measured; this rerun only validates the improved no-match behavior.
Rerun cost: ~$0.39 at verified Meta Standard rates.
