// Real-provider smoke: one tiny turn against the Meta Model API.
// Distinguishes SKIP (no key) from auth / model-access / rate-limit errors.
// Never prints the key. Exit 0 on OK or SKIP; exit 1 on provider failure.
async function main(): Promise<void> {
  const apiKey = process.env.META_API_KEY;
  const base = process.env.META_BASE_URL ?? "https://api.meta.ai/v1";
  const model = process.env.GENIE_MODEL ?? "muse-spark-1.3";
  if (!apiKey) {
    console.log("SKIP: META_API_KEY not configured. Add it to .env, then run: npm run genie:smoke");
    return;
  }
  const started = Date.now();
  let res: Response;
  try {
    // NOTE: base already includes /v1, so append only /chat/completions.
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply with exactly: gateway ok" }],
        max_tokens: 128,
      }),
    });
  } catch (e) {
    console.error(`PROVIDER_FAIL: network error reaching ${base}: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
  if (res.status === 401) {
    console.error("PROVIDER_FAIL: 401 authentication error — key invalid or revoked.");
    process.exit(1);
  }
  if (res.status === 403) {
    console.error("PROVIDER_FAIL: 403 model access denied for this key.");
    process.exit(1);
  }
  if (res.status === 404) {
    console.error(`PROVIDER_FAIL: 404 unknown endpoint or model ${JSON.stringify(model)}.`);
    process.exit(1);
  }
  if (res.status === 429) {
    console.error("PROVIDER_FAIL: 429 rate-limited; retry later.");
    process.exit(1);
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200);
    console.error(`PROVIDER_FAIL: HTTP ${res.status}: ${body}`);
    process.exit(1);
  }
  const body = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: unknown;
  };
  const text = body.choices?.[0]?.message?.content ?? "";
  console.log(
    `PROVIDER_OK model=${model} latencyMs=${Date.now() - started} text=${JSON.stringify(text.slice(0, 60))}`,
  );
}

main().catch((e) => {
  console.error("PROVIDER_FAIL:", e instanceof Error ? e.message : e);
  process.exit(1);
});
