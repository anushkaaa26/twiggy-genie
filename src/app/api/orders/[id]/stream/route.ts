import { resolveUserFromRequest } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      try {
        for (let i = 0; i < 30; i++) {
          const state = await trackOrder(user, id);
          send(state);
          if (state.status === "DELIVERED" || state.status === "CANCELLED") {
            break;
          }
          await new Promise((r) => setTimeout(r, 4000));
        }
      } catch (err) {
        send({ error: (err as Error).message });
      } finally {
        closed = true;
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
