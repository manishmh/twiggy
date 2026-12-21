// End-to-end smoke: eval token HTTP + real MCP client over Streamable HTTP.
// Usage: BASE=http://127.0.0.1:3000 npx tsx scripts/mcp-smoke.ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = process.env.BASE ?? "http://127.0.0.1:3000";

async function main(): Promise<void> {
  // 1. Health
  const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
  console.log("health:", JSON.stringify(health));

  // 2. Invalid profile rejected
  const bad = await fetch(`${BASE}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ diet: "keto", city: "Nowhere" }),
  });
  console.log("bad profile status:", bad.status);
  if (bad.status !== 400) throw new Error("expected 400 for bad profile");

  // 3. Valid profile -> token (exact contract: {"token": "..."})
  const good = await fetch(`${BASE}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 2000 }),
  });
  const goodBody = (await good.json()) as { token?: string };
  console.log("token status:", good.status, "has token:", typeof goodBody.token === "string");
  if (good.status !== 200 || !goodBody.token) throw new Error("token issue failed");
  const token = goodBody.token;

  // 4. No token -> 401
  const anon = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  console.log("anon mcp status:", anon.status);
  if (anon.status !== 401) throw new Error("expected 401 without token");

  // 5. Real MCP client through the full order flow
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "smoke", version: "0.1.0" });
  await client.connect(transport);
  const tools = await client.listTools();
  console.log("tools:", tools.tools.map((t) => t.name).join(","));

  const call = async (name: string, args: Record<string, unknown>) => {
    const res = (await client.callTool({ name, arguments: args })) as {
      isError?: boolean;
      content: Array<{ type: string; text?: string }>;
    };
    const text = res.content.map((c) => c.text ?? "").join("");
    console.log(`CALL ${name}:`, res.isError ? "APP_ERROR" : "OK", text.slice(0, 300));
    return { isError: res.isError, json: JSON.parse(text) as Record<string, unknown> };
  };

  const search = await call("search_restaurants", { city: "Bengaluru", diet: "veg" });
  const first = (search.json.restaurants as Array<{ id: string }>)[0];
  const menu = await call("get_menu", { restaurantId: first.id });
  const dish = (menu.json.dishes as Array<{ id: string; dietAllowed: boolean; allergenConflict: boolean }>).find(
    (d) => d.dietAllowed && !d.allergenConflict,
  );
  if (!dish) throw new Error("no suitable dish found");
  await call("add_to_cart", { dishId: dish.id, qty: 2 });
  await call("view_cart", {});
  const preview = await call("preview_order", {});
  const cid = (preview.json.preview as { confirmationId: string }).confirmationId;
  if (!cid) throw new Error("no confirmation issued");
  const placed = await call("place_order", { confirmationId: cid });
  const orderId = (placed.json.order as { orderId: string }).orderId;
  await call("track_order", { orderId });
  await call("cancel_order", { orderId });
  await client.close();
  console.log("SMOKE OK");
}

main().catch((e) => {
  console.error("SMOKE FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
