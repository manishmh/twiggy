// Chat-layer tests: profile context, /api/cart, UI-message protocol.
// Run against the dev branch database.
import { describe, expect, it } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { prisma } from "../lib/db";
import { issueEvalToken, isAuthError } from "../lib/auth-tokens";
import { handleGenieTurn, loadProfileSnapshot, normalizeMessages, profileContextLine } from "../lib/genie";
import { GET as cartGET } from "../app/api/cart/route";

async function makeUser(profile: { diet: string; allergens?: string[]; city?: string; budget?: number }) {
  const r = await issueEvalToken({ city: "Bengaluru", addressLine: "221 Test Street, Bengaluru", ...profile });
  if (isAuthError(r)) throw new Error(r.message);
  return r.userId;
}

describe("profile context", () => {
  it("builds a trusted snapshot without inventing fields", async () => {
    const userId = await makeUser({ diet: "veg", allergens: ["peanut"], city: "Mumbai", budget: 400 });
    const snap = await loadProfileSnapshot(userId);
    expect(snap).toMatchObject({ diet: "veg", allergens: ["peanut"], city: "Mumbai", budget: 400 });
    const line = profileContextLine(snap);
    expect(line).toContain("veg");
    expect(line).toContain("peanut");
    expect(line).toContain("Mumbai");
    expect(line).toContain("400");
    await prisma.evalUser.delete({ where: { id: userId } });
  });

  it("marks missing values as unset, never invented", () => {
    const line = profileContextLine({ diet: "jain", allergens: [], city: "Delhi", budget: null, hasLocation: false });
    expect(line).toContain("none declared");
    expect(line).toContain("not set");
    expect(line).toContain("not provided");
  });
});

describe("message normalization", () => {
  it("accepts UI parts and legacy content", () => {
    expect(
      normalizeMessages([{ role: "user", parts: [{ type: "text", text: "hi" }] }]),
    ).toEqual([{ role: "user", content: "hi" }]);
    expect(normalizeMessages([{ role: "user", content: "hi" }])).toEqual([
      { role: "user", content: "hi" },
    ]);
    expect(() => normalizeMessages([{ role: "user", parts: [{ type: "image" }] }])).not.toThrow();
    expect(() => normalizeMessages([{ role: "bot", content: "x" }])).toThrow();
  });
});

describe("/api/cart", () => {
  it("rejects unauthenticated cart reads", async () => {
    const res = await cartGET(new Request("http://localhost/api/cart"));
    expect(res.status).toBe(401);
  });

  it("returns the caller's cart", async () => {
    const userId = await makeUser({ diet: "veg" });
    const crypto = await import("node:crypto");
    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await prisma.evalToken.create({ data: { tokenHash, userId } });
    const res = await cartGET(
      new Request("http://localhost/api/cart", { headers: { authorization: `Bearer ${token}` } }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { cart: { lines: unknown[]; total: number } };
    expect(body.cart.lines).toEqual([]);
    await prisma.evalUser.delete({ where: { id: userId } });
  });
});

describe("genie UI-message protocol", () => {
  it("streams SSE for useChat-shaped messages", async () => {
    const userId = await makeUser({ diet: "veg" });
    const mock = new MockLanguageModelV4({
      doGenerate: [
        {
          content: [{ type: "text", text: "hello" }],
          finishReason: { unified: "stop", raw: "stop" },
          usage: {
            inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 1, text: 1, reasoning: 0 },
          },
          warnings: [],
        } as never,
      ],
    }) as never;
    const res = await handleGenieTurn({
      userId,
      body: { messages: [{ role: "user", parts: [{ type: "text", text: "hi" }] }] as never },
      model: mock,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    await prisma.evalUser.delete({ where: { id: userId } });
  });
});
