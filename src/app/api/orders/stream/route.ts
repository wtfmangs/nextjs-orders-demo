import { getCurrentUser } from "@/lib/auth";
import { subscribeOrderEvents } from "@/lib/events";

/**
 * Server-Sent Events: one long HTTP response that the server keeps writing to.
 * Simpler than WebSockets for one-way "server tells browser" updates, and it reconnects by itself.
 */
export async function GET(request: Request) {
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401 });

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup(); // The browser went away.
        }
      };
      send("retry: 3000\n\n");
      const unsubscribe = await subscribeOrderEvents((event) => send(`event: order\ndata: ${JSON.stringify(event)}\n\n`));
      // A comment line every 25 s keeps proxies from closing an idle connection.
      const heartbeat = setInterval(() => send(": ping\n\n"), 25_000);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };
      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
