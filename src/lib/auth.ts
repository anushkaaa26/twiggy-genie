import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { apiTokens, users, type DietType } from "@/db/schema";
import { getCityCoords } from "./geo";
import { normalizeAllergens } from "./guardrails";

export type AuthenticatedUser = typeof users.$inferSelect;

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateBearerToken(): string {
  return `tg_${crypto.randomBytes(24).toString("hex")}`;
}

export async function resolveUserFromToken(
  rawToken: string | null | undefined
): Promise<AuthenticatedUser | null> {
  if (!rawToken) return null;
  const db = getDb();
  const tokenHash = hashToken(rawToken.trim());

  const rows = await db
    .select({
      user: users,
      expiresAt: apiTokens.expiresAt,
    })
    .from(apiTokens)
    .innerJoin(users, eq(apiTokens.userId, users.id))
    .where(eq(apiTokens.tokenHash, tokenHash))
    .limit(1);

  if (rows.length === 0) return null;
  const { user, expiresAt } = rows[0];
  if (expiresAt && expiresAt.getTime() < Date.now()) {
    return null;
  }
  return user;
}

export async function resolveUserFromRequest(
  req: Request
): Promise<AuthenticatedUser | null> {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    return resolveUserFromToken(token);
  }
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)tg_token=([^;]+)/);
  if (match) {
    return resolveUserFromToken(decodeURIComponent(match[1]));
  }
  return null;
}

export async function createEvalUserAndToken(input: {
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number;
}): Promise<{ user: AuthenticatedUser; token: string }> {
  const db = getDb();
  const coords = getCityCoords(input.city);
  const rand = crypto.randomBytes(6).toString("hex");
  const email = `eval_${rand}@twiggy.local`;
  const passwordHash = await bcrypt.hash(rand, 6);

  const [user] = await db
    .insert(users)
    .values({
      email,
      passwordHash,
      name: `Eval User (${input.diet})`,
      address: `${input.city} Central (Eval Default)`,
      city: input.city,
      lat: coords.lat,
      lng: coords.lng,
      diet: input.diet,
      allergens: normalizeAllergens(input.allergens),
      defaultBudget: input.budget,
      isEvalUser: true,
    })
    .returning();

  const token = generateBearerToken();
  await db.insert(apiTokens).values({
    userId: user.id,
    tokenHash: hashToken(token),
    label: "eval",
  });

  return { user, token };
}

export async function signupUser(input: {
  email: string;
  password: string;
  name: string;
  address: string;
  city: string;
  diet: DietType;
  allergens: string[];
  defaultBudget: number;
}): Promise<{ user: AuthenticatedUser; token: string }> {
  const db = getDb();
  const coords = getCityCoords(input.city);
  const passwordHash = await bcrypt.hash(input.password, 10);

  const [user] = await db
    .insert(users)
    .values({
      email: input.email.trim().toLowerCase(),
      passwordHash,
      name: input.name.trim(),
      address: input.address.trim(),
      city: input.city.trim(),
      lat: coords.lat,
      lng: coords.lng,
      diet: input.diet,
      allergens: normalizeAllergens(input.allergens),
      defaultBudget: input.defaultBudget,
      isEvalUser: false,
    })
    .returning();

  const token = generateBearerToken();
  await db.insert(apiTokens).values({
    userId: user.id,
    tokenHash: hashToken(token),
    label: "web-session",
  });

  return { user, token };
}

export async function loginUser(
  email: string,
  password: string
): Promise<{ user: AuthenticatedUser; token: string } | null> {
  const db = getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()))
    .limit(1);

  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return null;

  const token = generateBearerToken();
  await db.insert(apiTokens).values({
    userId: user.id,
    tokenHash: hashToken(token),
    label: "web-session",
  });

  return { user, token };
}
