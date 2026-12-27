import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { guardrailEvents } from "@/db/schema";
import { resolveUserFromRequest } from "@/lib/auth";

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

  const db = getDb();
  const events = await db
    .select()
    .from(guardrailEvents)
    .where(eq(guardrailEvents.userId, user.id))
    .orderBy(desc(guardrailEvents.createdAt))
    .limit(30);

  return NextResponse.json({ events });
}
