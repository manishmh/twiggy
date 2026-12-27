import { isAuthError, resolveAppUser } from "@/lib/auth-tokens";
import { trackOrder, type OrderStatus } from "@/lib/commerce";

export const runtime = "nodejs";

const POLL_MS = 4000;
const HEARTBEAT_MS = 15000;
const MAX_MS = 10 * 60 * 1000;
const TERMINAL: OrderStatus[] = ["DELIVERED", "CANCELLED"];

/**
 * Live order-status stream (Server-Sent Events) driven by the same lazy
 * lifecycle the rest of the app uses — no invented transitions, no second
 * simulator. Emits `status` events only when the authoritative status
 * changes, plus `: ping` heartbeats, and closes after a terminal state.
 * Ownership is enforced by trackOrder on every poll.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await resolveAppUser(req);
  if (isAuthError(identity)) {
    return Response.json(
      { error: { code: identity.code, message: identity.message } },
      { status: identity.status },
    );
  }
  const { id } = await params;
  const first = await trackOrder(identity.userId, id);
  if (!first.ok) {
    return Response.json({ error: first.error }, { status: first.error.status });
  }

  const userId = identity.userId;
  const orderId = id;
  let lastStatus = first.data.status;
  const startedAt = Date.now();
  let lastBeat = Date.now();
  let timer: ReturnType<typeof setInterval> | undefined;
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const stop = () => {
        if (closed) return;
        closed = true;
        if (timer) clearInterval(timer);
        try {
          controller.close();
        } catch {
          // The client may already have cancelled the stream.
        }
      };
      const send = (event: string, data: unknown, eventId?: string) => {
        if (closed) return;
        controller.enqueue(
          enc.encode(`${eventId ? `id: ${eventId}\n` : ""}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };
      const ping = () => {
        if (!closed) controller.enqueue(enc.encode(`: ping\n\n`));
      };
      send("status", first.data, `${Date.now()}`);

      timer = setInterval(async () => {
        if (closed) return;
        try {
          if (Date.now() - startedAt > MAX_MS) {
            stop();
            return;
          }
          if (Date.now() - lastBeat >= HEARTBEAT_MS) {
            lastBeat = Date.now();
            ping();
          }
          const r = await trackOrder(userId, orderId);
          if (closed) return;
          if (!r.ok) {
            // Order vanished or ownership changed mid-stream: end honestly.
            send("error", { code: r.error.code, message: r.error.message });
            stop();
            return;
          }
          if (r.data.status !== lastStatus) {
            lastStatus = r.data.status;
            send("status", r.data, `${Date.now()}`);
          }
          if ((TERMINAL as string[]).includes(lastStatus)) stop();
        } catch {
          stop();
        }
      }, POLL_MS);
    },
    cancel() {
      // Client disconnected: stop the poll immediately so no timer leaks and
      // no late close() call hits an already-closed controller.
      closed = true;
      if (timer) clearInterval(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
