import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const results = await searchRestaurants(user, {
    city: searchParams.get("city") ?? undefined,
    cuisine: searchParams.get("cuisine") ?? undefined,
    query: searchParams.get("query") ?? undefined,
    maxEta: searchParams.get("maxEta")
      ? Number(searchParams.get("maxEta"))
      : undefined,
    minRating: searchParams.get("minRating")
      ? Number(searchParams.get("minRating"))
      : undefined,
    maxPrice: searchParams.get("maxPrice")
      ? Number(searchParams.get("maxPrice"))
      : undefined,
    openOnly: searchParams.get("openOnly") === "true",
  });

  return NextResponse.json({ restaurants: results });
}
