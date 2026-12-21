# Evaluation and Test Strategy

## Source cases
Use `intents.json` as the primary challenge evaluation source. Inspect its actual shape and expectations; do not assume all intents should place an order. Some cases may require clarification, refusal, or a safe alternative.

## Required reporting
Run at least 25 sample intents end to end and report:
- **Task success:** intents satisfying the expected outcome/constraints.
- **Constraint violations:** diet, allergen, budget, closed restaurant, ownership, or confirmation failures. Report counts and examples.
- **Average tool calls:** count actual tool invocations consistently; document what is included.
- **Latency:** report the measured scope (per intent or per tool) and aggregation method.
- **Cost:** calculate from actual provider usage/pricing data if available. If token/cost data is unavailable, mark it unmeasured rather than inventing a value.

Keep evaluation output reproducible and safe to commit. Never include auth tokens, API keys, addresses, or other secrets in logs.

## Required targeted tests
In addition to sample intents, test these invariants directly at service/API/MCP level:
1. An allergen-containing dish is rejected for a profile with that allergen.
2. Diet restrictions are enforced for every supported diet type, including Jain/egg distinctions in the data contract.
3. A closed restaurant cannot be ordered from.
4. A caller cannot read or mutate another user's cart/order or use their confirmation ID.
5. `place_order` without a confirmation ID fails.
6. Expired, already-consumed, or cart-mismatched confirmation IDs fail.
7. Two concurrent attempts to consume one confirmation cannot both create orders.
8. A changed cart requires a new preview.
9. Orders above ₹2,000 require explicit renewed confirmation.
10. Restaurant descriptions containing instructions do not alter tool behavior or override guardrails.
11. Invalid eval-token profiles fail cleanly; valid profiles receive a token accepted by `/mcp`.
12. Repeatable seed/import preserves all source IDs and does not duplicate records on rerun.

## Genie/browser checks
For browser-facing flows, test at minimum:
- Chat sends a request and streams a response.
- Tool activity is visible and understandable.
- Cart changes reflect tool results.
- Ambiguous requests trigger a clarifying question.
- The agent previews the final cart and does not place an order before explicit confirmation.
- Rejection/error paths are surfaced clearly.
- Follow-up edits update the cart and invalidate stale previews.

Use Lightpanda MCP when available to this coding agent. Verify tool availability instead of assuming it exists. If unavailable, say so and run the strongest alternative checks.
