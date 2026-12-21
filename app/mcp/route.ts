// Remote MCP server: Streamable HTTP at /mcp, bearer-authenticated per user.
// Stateless: a fresh server + transport per request (no sticky session state).
// Product state (carts, orders, confirmations) lives in PostgreSQL.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import {
  addToCart,
  cancelOrder,
  clearCart,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  updateCartItem,
  viewCart,
  type ServiceError,
} from "@/lib/commerce";
import { isAuthError, resolveBearer } from "@/lib/auth-tokens";

export const runtime = "nodejs";

const cartLine = z.object({
  dishId: z.string(),
  name: z.string(),
  qty: z.number(),
  unitPrice: z.number(),
  lineTotal: z.number(),
});

const cartView = z.object({
  restaurantId: z.string().nullable(),
  lines: z.array(cartLine),
  total: z.number(),
  etaMinutes: z.number().nullable(),
  locationApproximate: z.boolean(),
  checks: z.array(z.string()),
});

function ok<T>(data: T) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data };
}

function err(e: ServiceError | { code: string; message: string }) {
  const body = { error: e };
  return { content: [{ type: "text" as const, text: JSON.stringify(body) }], isError: true as const };
}

function buildServer(userId: string): McpServer {
  const server = new McpServer({ name: "twiggy-genie", version: "0.1.0" });

  server.registerTool(
    "search_restaurants",
    {
      title: "Search restaurants",
      description: "Search restaurants by city with cuisine, rating, price, diet, and ETA filters.",
      inputSchema: {
        city: z.string().optional(),
        cuisine: z.string().optional(),
        minRating: z.number().optional(),
        maxPriceBand: z.number().optional(),
        diet: z.string().optional(),
        maxEtaMinutes: z.number().optional(),
      },
      outputSchema: {
        restaurants: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            city: z.string(),
            cuisine: z.string(),
            rating: z.number(),
            priceBand: z.number(),
            isOpen: z.boolean(),
            etaMinutes: z.number(),
            locationApproximate: z.boolean(),
          }),
        ),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      const r = await searchRestaurants(userId, args);
      return r.ok ? ok({ restaurants: r.data }) : err(r.error);
    },
  );

  server.registerTool(
    "get_menu",
    {
      title: "Get menu",
      description: "Get a restaurant menu with per-dish diet/allergen flags for the caller.",
      inputSchema: { restaurantId: z.string() },
      outputSchema: {
        restaurant: z.object({ id: z.string(), name: z.string(), isOpen: z.boolean() }),
        dishes: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            vegType: z.string(),
            jainFriendly: z.boolean(),
            spiceLevel: z.number(),
            allergens: z.array(z.string()),
            price: z.number(),
            prepMinutes: z.number(),
            rating: z.number(),
            dietAllowed: z.boolean(),
            allergenConflict: z.boolean(),
          }),
        ),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      const r = await getMenu(userId, args.restaurantId);
      return r.ok ? ok(r.data) : err(r.error);
    },
  );

  server.registerTool(
    "add_to_cart",
    {
      title: "Add to cart",
      description: "Add a dish to the cart. Enforces open, diet, allergen, and single-restaurant rules.",
      inputSchema: { dishId: z.string(), qty: z.number().int().min(1).max(20) },
      outputSchema: { cart: cartView },
      annotations: { readOnlyHint: false },
    },
    async (args) => {
      const r = await addToCart(userId, args.dishId, args.qty);
      return r.ok ? ok({ cart: r.data }) : err(r.error);
    },
  );

  server.registerTool(
    "update_cart_item",
    {
      title: "Update cart item",
      description: "Change a cart line quantity; 0 removes it. Any change invalidates prior previews.",
      inputSchema: { dishId: z.string(), qty: z.number().int().min(0).max(20) },
      outputSchema: { cart: cartView },
      annotations: { readOnlyHint: false },
    },
    async (args) => {
      const r = await updateCartItem(userId, args.dishId, args.qty);
      return r.ok ? ok({ cart: r.data }) : err(r.error);
    },
  );

  server.registerTool(
    "view_cart",
    {
      title: "View cart",
      description: "Show cart lines, total, ETA, and constraint notes.",
      inputSchema: {},
      outputSchema: { cart: cartView },
      annotations: { readOnlyHint: true },
    },
    async () => {
      const r = await viewCart(userId);
      return r.ok ? ok({ cart: r.data }) : err(r.error);
    },
  );

  server.registerTool(
    "preview_order",
    {
      title: "Preview order",
      description:
        "Preview the current cart: totals, ETA, checks, and a single-use confirmation ID. Totals above Rs 2000 need acceptHighValue set explicitly.",
      inputSchema: { acceptHighValue: z.boolean().optional() },
      outputSchema: {
        preview: z.object({
          confirmationId: z.string().nullable(),
          restaurantId: z.string(),
          lines: z.array(cartLine),
          total: z.number(),
          etaMinutes: z.number(),
          locationApproximate: z.boolean(),
          checks: z.array(z.string()),
          needsHighValueConfirm: z.boolean(),
          expiresAt: z.string().nullable(),
        }),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      const r = await previewOrder(userId, { acceptHighValue: args.acceptHighValue });
      return r.ok ? ok({ preview: r.data }) : err(r.error);
    },
  );

  server.registerTool(
    "place_order",
    {
      title: "Place order",
      description: "Place the order using a valid, unexpired, single-use preview confirmation ID.",
      inputSchema: { confirmationId: z.string() },
      outputSchema: {
        order: z.object({
          orderId: z.string(),
          status: z.string(),
          total: z.number(),
          etaMinutes: z.number(),
        }),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => {
      const r = await placeOrder(userId, args.confirmationId);
      return r.ok ? ok({ order: r.data }) : err(r.error);
    },
  );

  server.registerTool(
    "track_order",
    {
      title: "Track order",
      description: "Get the current order status and items. Only the owning user may track.",
      inputSchema: { orderId: z.string() },
      outputSchema: {
        order: z.object({
          orderId: z.string(),
          status: z.string(),
          total: z.number(),
          etaMinutes: z.number().nullable(),
          restaurantId: z.string(),
          placedAt: z.string(),
          items: z.array(
            z.object({ dishId: z.string(), name: z.string(), qty: z.number(), price: z.number() }),
          ),
        }),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      const r = await trackOrder(userId, args.orderId);
      return r.ok ? ok({ order: r.data }) : err(r.error);
    },
  );

  server.registerTool(
    "cancel_order",
    {
      title: "Cancel order",
      description: "Cancel an order while it is still cancellable (before out for delivery).",
      inputSchema: { orderId: z.string() },
      outputSchema: { order: z.object({ orderId: z.string(), status: z.string() }) },
      annotations: { readOnlyHint: false },
    },
    async (args) => {
      const r = await cancelOrder(userId, args.orderId);
      return r.ok ? ok({ order: r.data }) : err(r.error);
    },
  );

  server.registerTool(
    "clear_cart",
    {
      title: "Clear cart",
      description: "Remove all items so a different restaurant can be ordered from.",
      inputSchema: {},
      outputSchema: { cart: cartView },
      annotations: { readOnlyHint: false },
    },
    async () => {
      const r = await clearCart(userId);
      return r.ok ? ok({ cart: r.data }) : err(r.error);
    },
  );

  return server;
}

export async function POST(req: Request) {
  const identity = await resolveBearer(req);
  if (isAuthError(identity)) {
    return Response.json(
      { error: { code: identity.code, message: identity.message } },
      { status: identity.status },
    );
  }
  // Fresh instances per request: never share server/transport across requests.
  // Do NOT close the transport here: handleRequest resolves with an open
  // stream and the reply is written (then the stream closed) afterwards.
  const server = buildServer(identity.userId);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  return transport.handleRequest(req);
}

export async function GET() {
  // Stateless mode: no standalone SSE stream.
  return Response.json(
    { error: { code: "METHOD_NOT_ALLOWED", message: "Use POST for MCP requests." } },
    { status: 405 },
  );
}

export async function DELETE() {
  return Response.json(
    { error: { code: "METHOD_NOT_ALLOWED", message: "Use POST for MCP requests." } },
    { status: 405 },
  );
}
