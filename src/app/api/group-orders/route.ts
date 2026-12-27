import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { groupOrders } from "@/db/schema";
import { resolveUserFromRequest } from "@/lib/auth";
import { mergeGroupConstraints } from "@/lib/guardrails";

const CreateGroupSchema = z.object({
  restaurantId: z.string().optional(),
});

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CreateGroupSchema.safeParse(body);
  const code = crypto.randomBytes(3).toString("hex").toUpperCase();
  const participants = [
    { name: user.name, diet: user.diet, allergens: user.allergens },
  ];

  const db = getDb();
  await db.insert(groupOrders).values({
    code,
    hostUserId: user.id,
    restaurantId: parsed.success ? parsed.data.restaurantId ?? null : null,
    participants,
  });

  return NextResponse.json({
    code,
    sharePath: `/group/${code}`,
    mergedConstraints: mergeGroupConstraints(participants),
  });
}
