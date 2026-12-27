import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { users } from "@/db/schema";
import { resolveUserFromRequest } from "@/lib/auth";
import { getCityCoords } from "@/lib/geo";
import { normalizeAllergens } from "@/lib/guardrails";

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
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      address: user.address,
      city: user.city,
      diet: user.diet,
      allergens: user.allergens,
      defaultBudget: user.defaultBudget,
    },
  });
}

const UpdateProfileSchema = z.object({
  address: z.string().min(2).optional(),
  city: z.string().min(1).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().int().positive().optional(),
});

export async function PATCH(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const parsed = UpdateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile update" }, { status: 400 });
  }

  const db = getDb();
  const nextCity = parsed.data.city ?? user.city;
  const coords = parsed.data.city ? getCityCoords(nextCity) : { lat: user.lat, lng: user.lng };

  const [updated] = await db
    .update(users)
    .set({
      address: parsed.data.address ?? user.address,
      city: nextCity,
      lat: coords.lat,
      lng: coords.lng,
      diet: parsed.data.diet ?? user.diet,
      allergens: parsed.data.allergens
        ? normalizeAllergens(parsed.data.allergens)
        : user.allergens,
      defaultBudget: parsed.data.defaultBudget ?? user.defaultBudget,
    })
    .where(eq(users.id, user.id))
    .returning();

  return NextResponse.json({
    user: {
      id: updated.id,
      email: updated.email,
      name: updated.name,
      address: updated.address,
      city: updated.city,
      diet: updated.diet,
      allergens: updated.allergens,
      defaultBudget: updated.defaultBudget,
    },
  });
}
