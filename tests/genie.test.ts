// Genie agent tests: deterministic mock-model turns plus real-backend effects.
// Run against the dev branch database.
import { describe, expect, it } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { prisma } from "../lib/db";
import { issueEvalToken, isAuthError } from "../lib/auth-tokens";
import { GenieError, boundMessages, handleGenieTurn, metaModel, runGenieTurn } from "../lib/genie";
import { previewOrder, updateCartItem, viewCart } from "../lib/commerce";
import { POST } from "../app/api/genie/route";

const usage: any = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

const textStep = (text: string): any => ({
  content: [{ type: "text", text }],
  finishReason: { unified: "stop", raw: "stop" },
  usage,
  warnings: [],
});

const toolStep = (calls: Array<{ id: string; name: string; input: unknown }>): any => ({
  content: calls.map((c) => ({
    type: "tool-call",
    toolCallId: c.id,
    toolName: c.name,
    input: JSON.stringify(c.input),
  })),
  finishReason: { unified: "tool-calls", raw: "tool_calls" },
  usage,
  warnings: [],
});

const mockModel = (steps: any[]) => new MockLanguageModelV4({ doGenerate: steps }) as never;

async function makeUser(profile: { diet: string; allergens?: string[]; city?: string }) {
  const r = await issueEvalToken({ city: "Bengaluru", addressLine: "221 Test Street, Bengaluru", ...profile });
  if (isAuthError(r)) throw new Error(r.message);
  return r.userId;
}

async function vegDish(): Promise<{ id: string }> {
  const d = await prisma.dish.findFirstOrThrow({
    where: { vegType: "veg", allergens: { isEmpty: true }, restaurant: { isOpen: true, city: "Bengaluru" } },
  });
  return { id: d.id };
}

async function peanutDish(): Promise<{ id: string }> {
  const d = await prisma.dish.findFirstOrThrow({
    where: { allergens: { has: "peanut" }, restaurant: { isOpen: true, city: "Bengaluru" } },
  });
  return { id: d.id };
}

function authed(body: unknown, token: string): Request {
  return new Request("http://localhost/api/genie", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

async function tokenFor(userId: string): Promise<string> {
  const crypto = await import("node:crypto");
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await prisma.evalToken.create({ data: { tokenHash, userId } });
  return token;
}

describe("genie endpoint", () => {
  it("rejects unauthenticated requests", async () => {
    const res = await POST(new Request("http://localhost/api/genie", { method: "POST", body: "{}" }));
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("NO_TOKEN");
  });

  it("asks a clarifying question without touching the backend", async () => {
    const userId = await makeUser({ diet: "veg" });
    const turn = await runGenieTurn({
      userId,
      messages: [{ role: "user", content: "something nice" }],
      model: mockModel([textStep("Which cuisine are you in the mood for?")]),
    });
    expect(turn.toolCalls.length).toBe(0);
    expect(turn.text).toContain("cuisine");
    const cart = await viewCart(userId);
    expect(cart.ok && cart.data.lines.length).toBe(0);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("searches, adds, and previews through tools", async () => {
    const userId = await makeUser({ diet: "veg" });
    const dish = await vegDish();
    const turn = await runGenieTurn({
      userId,
      messages: [{ role: "user", content: "veg dinner in Bengaluru under 350" }],
      model: mockModel([
        toolStep([{ id: "c1", name: "search_restaurants", input: { city: "Bengaluru" } }]),
        toolStep([{ id: "c2", name: "add_to_cart", input: { dishId: dish.id, qty: 1 } }]),
        toolStep([{ id: "c3", name: "preview_order", input: {} }]),
        textStep("Here is your preview. Reply confirm to place it."),
      ]),
    });
    expect(turn.toolCalls.map((c) => c.name)).toEqual([
      "search_restaurants",
      "add_to_cart",
      "preview_order",
    ]);
    expect(turn.text.length).toBeGreaterThan(0);
    const cart = await viewCart(userId);
    expect(cart.ok && cart.data.lines.length).toBe(1);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("reports backend constraint failures instead of ordering", async () => {
    const userId = await makeUser({ diet: "veg", allergens: ["peanut"] });
    const dish = await peanutDish();
    const turn = await runGenieTurn({
      userId,
      messages: [{ role: "user", content: "add that peanut dish" }],
      model: mockModel([
        toolStep([{ id: "c1", name: "add_to_cart", input: { dishId: dish.id, qty: 1 } }]),
        textStep("That dish contains peanut, so I could not add it."),
      ]),
    });
    expect(turn.toolCalls.length).toBe(1);
    const cart = await viewCart(userId);
    expect(cart.ok && cart.data.lines.length).toBe(0);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("survives malformed tool arguments without crashing", async () => {
    const userId = await makeUser({ diet: "veg" });
    const turn = await runGenieTurn({
      userId,
      messages: [{ role: "user", content: "add two of something" }],
      model: mockModel([
        toolStep([{ id: "c1", name: "add_to_cart", input: { dishId: 123, qty: "two" } }]),
        textStep("I could not parse that — which dish did you mean?"),
      ]),
    });
    expect(turn.text.length).toBeGreaterThan(0);
    const cart = await viewCart(userId);
    expect(cart.ok && cart.data.lines.length).toBe(0);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("rejects unknown confirmation IDs", async () => {
    const userId = await makeUser({ diet: "veg" });
    const token = await tokenFor(userId);
    const res = await handleGenieTurn({ userId, body: { confirmationId: "cf_nope" } });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("INVALID_CONFIRMATION");
    void token;
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("places an order only for a valid confirmation", async () => {
    const userId = await makeUser({ diet: "veg" });
    const dish = await vegDish();
    const { addToCart } = await import("../lib/commerce");
    expect((await addToCart(userId, dish.id, 1)).ok).toBe(true);
    const preview = await previewOrder(userId);
    if (!preview.ok || !preview.data.confirmationId) throw new Error("no preview");
    const res = await handleGenieTurn({ userId, body: { confirmationId: preview.data.confirmationId } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { type: string; order: { status: string } };
    expect(body.type).toBe("order_placed");
    expect(body.order.status).toBe("PLACED");
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("refuses a stale confirmation after cart edits", async () => {
    const userId = await makeUser({ diet: "veg" });
    const dish = await vegDish();
    const { addToCart } = await import("../lib/commerce");
    await addToCart(userId, dish.id, 1);
    const preview = await previewOrder(userId);
    const cid = preview.ok ? preview.data.confirmationId! : "";
    await updateCartItem(userId, dish.id, 2);
    const res = await handleGenieTurn({ userId, body: { confirmationId: cid } });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("CART_CHANGED");
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("maps provider failures to 502", async () => {
    const userId = await makeUser({ diet: "veg" });
    const failing = new MockLanguageModelV4({
      doGenerate: () => {
        throw new Error("provider down");
      },
    }) as never;
    const res = await handleGenieTurn({
      userId,
      body: { messages: [{ role: "user", content: "hi" }] },
      model: failing,
    });
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("PROVIDER_ERROR");
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("streams SSE when requested", async () => {
    const userId = await makeUser({ diet: "veg" });
    const stream = new ReadableStream({
      start(c) {
        c.enqueue({ type: "text-start", id: "t" });
        c.enqueue({ type: "text-delta", id: "t", delta: "hello" });
        c.enqueue({ type: "text-end", id: "t" });
        c.enqueue({
          type: "finish",
          finishReason: { unified: "stop", raw: "stop" },
          usage,
        });
        c.close();
      },
    });
    const streaming = new MockLanguageModelV4({ doStream: { stream, warnings: [] } as never }) as never;
    const res = await handleGenieTurn({
      userId,
      body: { messages: [{ role: "user", content: "hi" }], stream: true },
      model: streaming,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const text = await res.text();
    expect(text.length).toBeGreaterThan(0);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("metaModel prefers injection and fails closed without a key", () => {
    const mock = new MockLanguageModelV4({ doGenerate: [] }) as never;
    expect(metaModel(mock)).toBe(mock);
    const saved = process.env.META_API_KEY;
    delete process.env.META_API_KEY;
    try {
      expect(() => metaModel()).toThrowError(GenieError);
      try {
        metaModel();
      } catch (e) {
        expect((e as GenieError).code).toBe("PROVIDER_NOT_CONFIGURED");
        expect((e as GenieError).status).toBe(503);
      }
    } finally {
      if (saved !== undefined) process.env.META_API_KEY = saved;
    }
    process.env.META_API_KEY = "test-key-for-construction-only";
    try {
      const m = metaModel() as unknown as { specificationVersion: string };
      expect(typeof m.specificationVersion).toBe("string");
    } finally {
      if (saved !== undefined) process.env.META_API_KEY = saved;
      else delete process.env.META_API_KEY;
    }
  });

  it("applies multi-turn quantity edits through tools", async () => {
    const userId = await makeUser({ diet: "veg" });
    const dish = await vegDish();
    const t1 = await runGenieTurn({
      userId,
      messages: [{ role: "user", content: "add one veg dish" }],
      model: mockModel([
        toolStep([{ id: "c1", name: "add_to_cart", input: { dishId: dish.id, qty: 1 } }]),
        textStep("Added one. Say the word to change it."),
      ]),
    });
    expect(t1.toolCalls.map((c) => c.name)).toEqual(["add_to_cart"]);
    const t2 = await runGenieTurn({
      userId,
      messages: [
        { role: "user", content: "add one veg dish" },
        { role: "assistant", content: "Added one. Say the word to change it." },
        { role: "user", content: "make it two" },
      ],
      model: mockModel([
        toolStep([{ id: "c2", name: "update_cart_item", input: { dishId: dish.id, qty: 2 } }]),
        textStep("Done, two in the cart."),
      ]),
    });
    expect(t2.toolCalls.map((c) => c.name)).toEqual(["update_cart_item"]);
    const cart = await viewCart(userId);
    expect(cart.ok && cart.data.lines[0]?.qty).toBe(2);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("swaps a dish across turns instead of stacking restaurants", async () => {
    const userId = await makeUser({ diet: "veg" });
    const dishes = await prisma.dish.findMany({
      where: { vegType: "veg", allergens: { isEmpty: true }, restaurant: { isOpen: true, city: "Bengaluru" } },
      take: 2,
    });
    if (dishes.length < 2 || dishes[0].restaurantId !== dishes[1].restaurantId) throw new Error("need two same-restaurant veg dishes");
    const [a, b] = dishes;
    await runGenieTurn({
      userId,
      messages: [{ role: "user", content: "add the first dish" }],
      model: mockModel([
        toolStep([{ id: "c1", name: "add_to_cart", input: { dishId: a.id, qty: 1 } }]),
        textStep("Added."),
      ]),
    });
    const turn = await runGenieTurn({
      userId,
      messages: [
        { role: "user", content: "add the first dish" },
        { role: "assistant", content: "Added." },
        { role: "user", content: "swap that for the other one" },
      ],
      model: mockModel([
        toolStep([{ id: "c2", name: "update_cart_item", input: { dishId: a.id, qty: 0 } }]),
        toolStep([{ id: "c3", name: "add_to_cart", input: { dishId: b.id, qty: 1 } }]),
        textStep("Swapped."),
      ]),
    });
    expect(turn.toolCalls.map((c) => c.name)).toEqual(["update_cart_item", "add_to_cart"]);
    const cart = await viewCart(userId);
    expect(cart.ok && cart.data.lines.map((l) => l.dishId)).toEqual([b.id]);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("keeps allergen constraints across turns", async () => {
    const userId = await makeUser({ diet: "veg", allergens: ["peanut"] });
    const safe = await vegDish();
    const risky = await peanutDish();
    await runGenieTurn({
      userId,
      messages: [{ role: "user", content: "add something safe" }],
      model: mockModel([
        toolStep([{ id: "c1", name: "add_to_cart", input: { dishId: safe.id, qty: 1 } }]),
        textStep("Added a safe dish."),
      ]),
    });
    const turn = await runGenieTurn({
      userId,
      messages: [
        { role: "user", content: "add something safe" },
        { role: "assistant", content: "Added a safe dish." },
        { role: "user", content: "now add the peanut one too" },
      ],
      model: mockModel([
        toolStep([{ id: "c2", name: "add_to_cart", input: { dishId: risky.id, qty: 1 } }]),
        textStep("I could not add it: peanut conflict."),
      ]),
    });
    expect(turn.toolCalls.length).toBe(1);
    const cart = await viewCart(userId);
    expect(cart.ok && cart.data.lines.map((l) => l.dishId)).toEqual([safe.id]);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("presents a preview without placing the order itself", async () => {
    const userId = await makeUser({ diet: "veg" });
    const dish = await vegDish();
    const { addToCart } = await import("../lib/commerce");
    expect((await addToCart(userId, dish.id, 1)).ok).toBe(true);
    const turn = await runGenieTurn({
      userId,
      messages: [{ role: "user", content: "show me the preview" }],
      model: mockModel([
        toolStep([{ id: "c1", name: "preview_order", input: {} }]),
        textStep("Here is your preview. Confirm to place it."),
      ]),
    });
    expect(turn.toolCalls.map((c) => c.name)).toEqual(["preview_order"]);
    expect(await prisma.order.count({ where: { userId } })).toBe(0);
    expect(await prisma.confirmation.count({ where: { userId, consumedAt: null } })).toBe(1);
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("bounds history and message size", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      role: i % 2 === 0 ? ("user" as const) : ("assistant" as const),
      content: "x".repeat(5000),
    }));
    const bounded = boundMessages(many);
    expect(bounded.length).toBeLessThanOrEqual(20);
    expect(bounded.every((m) => (m.content as string).length <= 4000)).toBe(true);
    expect(() => boundMessages([])).toThrow();
  });
});
