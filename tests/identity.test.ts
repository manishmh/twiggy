// Identity-spine review: both eval-token users and managed-Neon-Auth users
// must be able to own carts, orders, and confirmations through one model.
// A managed user is an EvalUser with managedSub set (what the future signup
// link creates); commerce functions only ever see the EvalUser id.
import { describe, expect, it } from "vitest";
import { prisma } from "../lib/db.js";
import {
  addToCart,
  cancelOrder,
  placeOrder,
  previewOrder,
  trackOrder,
  viewCart,
} from "../lib/commerce.js";
import { issueEvalToken, isAuthError } from "../lib/auth-tokens.js";

describe("identity spine supports both flows", () => {
  it("managed-linked user owns the full order lifecycle", async () => {
    const user = await prisma.evalUser.create({
      data: {
        managedSub: "test-managed-sub-001",
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        addressLine: "221 Test Street, Bengaluru",
      },
    });
    const dish = await prisma.dish.findFirstOrThrow({
      where: { vegType: "veg", restaurant: { isOpen: true, city: "Bengaluru" } },
    });

    expect((await addToCart(user.id, dish.id, 1)).ok).toBe(true);
    const preview = await previewOrder(user.id);
    expect(preview.ok && preview.data.confirmationId).toBeTruthy();
    const placed = await placeOrder(user.id, preview.ok ? preview.data.confirmationId! : "");
    expect(placed.ok).toBe(true);
    const orderId = placed.ok ? placed.data.orderId : "";
    const tracked = await trackOrder(user.id, orderId);
    expect(tracked.ok && tracked.data.orderId).toBe(orderId);
    const cancelled = await cancelOrder(user.id, orderId);
    expect(cancelled.ok).toBe(true);

    await prisma.evalUser.delete({ where: { id: user.id } });
  });

  it("eval user and managed user are mutually isolated", async () => {
    const evalRes = await issueEvalToken({
      city: "Bengaluru",
      diet: "veg",
      addressLine: "221 Test Street, Bengaluru",
    });
    if (isAuthError(evalRes)) throw new Error(evalRes.message);
    const managed = await prisma.evalUser.create({
      data: { managedSub: "test-managed-sub-002", diet: "veg", city: "Bengaluru" },
    });
    const dish = await prisma.dish.findFirstOrThrow({
      where: { vegType: "veg", restaurant: { isOpen: true, city: "Bengaluru" } },
    });

    await addToCart(evalRes.userId, dish.id, 1);
    // Managed user sees an empty cart and cannot touch the eval user's order.
    const view = await viewCart(managed.id);
    expect(view.ok && view.data.lines.length).toBe(0);
    const preview = await previewOrder(evalRes.userId);
    const cid = preview.ok ? preview.data.confirmationId! : "";
    expect((await placeOrder(managed.id, cid)).ok).toBe(false);
    const placed = await placeOrder(evalRes.userId, cid);
    expect(placed.ok).toBe(true);
    const orderId = placed.ok ? placed.data.orderId : "";
    expect((await trackOrder(managed.id, orderId)).ok).toBe(false);
    expect((await cancelOrder(managed.id, orderId)).ok).toBe(false);

    await prisma.evalUser.delete({ where: { id: evalRes.userId } });
    await prisma.evalUser.delete({ where: { id: managed.id } });
  });
});
