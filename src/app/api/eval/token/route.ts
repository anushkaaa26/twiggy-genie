import { NextResponse } from "next/server";
import { z } from "zod";
import { createEvalUserAndToken } from "@/lib/auth";

const EvalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1).default("Bengaluru"),
  budget: z.number().int().positive().default(500),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = EvalTokenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid eval profile", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { token, user } = await createEvalUserAndToken(parsed.data);
    return NextResponse.json({
      token,
      user: {
        id: user.id,
        diet: user.diet,
        allergens: user.allergens,
        city: user.city,
        budget: user.defaultBudget,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to create eval token" },
      { status: 500 }
    );
  }
}
