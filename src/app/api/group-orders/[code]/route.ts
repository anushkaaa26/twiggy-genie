import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { dishes, groupOrderItems, groupOrders, restaurants } from "@/db/schema";
import {
  checkDishSafety,
  mergeGroupConstraints,
  normalizeAllergens,
} from "@/lib/guardrails";

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const db = getDb();
  const [group] = await db
    .select()
    .from(groupOrders)
    .where(eq(groupOrders.code, code))
    .limit(1);

  if (!group) {
    return NextResponse.json({ error: "Group order not found" }, { status: 404 });
  }

  const items = await db
    .select({
      id: groupOrderItems.id,
      participantName: groupOrderItems.participantName,
      quantity: groupOrderItems.quantity,
      dish: dishes,
    })
    .from(groupOrderItems)
    .innerJoin(dishes, eq(groupOrderItems.dishId, dishes.id))
    .where(eq(groupOrderItems.groupCode, code));

  const merged = mergeGroupConstraints(group.participants);
  return NextResponse.json({ group, items, mergedConstraints: merged });
}

const GroupActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("join"),
    name: z.string().min(1),
    diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
    allergens: z.array(z.string()).default([]),
  }),
  z.object({
    action: z.literal("add_item"),
    participantName: z.string().min(1),
    dishId: z.string().min(1),
    quantity: z.number().int().min(1).max(20).default(1),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const db = getDb();
  const [group] = await db
    .select()
    .from(groupOrders)
    .where(eq(groupOrders.code, code))
    .limit(1);

  if (!group) {
    return NextResponse.json({ error: "Group order not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = GroupActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (parsed.data.action === "join") {
    const joinData = parsed.data;
    const nextParticipants = [
      ...group.participants.filter((p) => p.name !== joinData.name),
      {
        name: joinData.name,
        diet: joinData.diet,
        allergens: normalizeAllergens(joinData.allergens),
      },
    ];
    await db
      .update(groupOrders)
      .set({ participants: nextParticipants })
      .where(eq(groupOrders.code, code));

    return NextResponse.json({
      participants: nextParticipants,
      mergedConstraints: mergeGroupConstraints(nextParticipants),
    });
  }

  // Enforce combined group diet + union of all participants' allergens!
  const [row] = await db
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, parsed.data.dishId))
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: "Dish not found" }, { status: 404 });
  }

  const merged = mergeGroupConstraints(group.participants);
  const safety = checkDishSafety(
    { diet: merged.strictestDiet, allergens: merged.allAllergens },
    row.dish,
    row.restaurant
  );
  if (!safety.allowed) {
    return NextResponse.json(
      { error: safety.reason, code: safety.code },
      { status: 403 }
    );
  }

  await db.insert(groupOrderItems).values({
    groupCode: code,
    participantName: parsed.data.participantName,
    dishId: parsed.data.dishId,
    quantity: parsed.data.quantity,
  });

  return NextResponse.json({ ok: true, mergedConstraints: merged });
}
