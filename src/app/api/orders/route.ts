import { NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/db";
import { resolveUserFromRequest } from "@/lib/auth";
import {
  cancelOrder,
  CommerceError,
  listUserOrders,
  placeOrder,
  previewOrder,
} from "@/lib/commerce";

export async function GET(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured in .env", dbMissing: true },
      { status: 503 }
    );
  }
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orders = await listUserOrders(user);
  return NextResponse.json({ orders });
}

const OrderActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("preview") }),
  z.object({
    action: z.literal("place"),
    confirmationId: z.string().min(1),
    highValueConfirmed: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("cancel"),
    orderId: z.string().min(1),
  }),
]);

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = OrderActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order action" }, { status: 400 });
    }

    if (parsed.data.action === "preview") {
      return NextResponse.json(await previewOrder(user));
    }
    if (parsed.data.action === "place") {
      return NextResponse.json(
        await placeOrder(
          user,
          parsed.data.confirmationId,
          parsed.data.highValueConfirmed
        )
      );
    }
    return NextResponse.json(await cancelOrder(user, parsed.data.orderId));
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}
