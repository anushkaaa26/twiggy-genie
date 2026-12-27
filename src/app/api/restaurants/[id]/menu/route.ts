import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { CommerceError, getMenu } from "@/lib/commerce";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const data = await getMenu(user, id, {
      includeUnsafe: searchParams.get("includeUnsafe") === "true",
      maxPrice: searchParams.get("maxPrice")
        ? Number(searchParams.get("maxPrice"))
        : undefined,
      query: searchParams.get("query") ?? undefined,
    });
    return NextResponse.json(data);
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
