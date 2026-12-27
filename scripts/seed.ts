try {
  process.loadEnvFile(".env.local");
} catch {
  // ignore if .env.local does not exist
}
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { getDb } from "../src/db";
import {
  apiTokens,
  dishes,
  restaurants,
  users,
  type DietType,
  type VegType,
} from "../src/db/schema";
import { hashToken } from "../src/lib/auth";
import { getCityCoords } from "../src/lib/geo";
import { normalizeAllergens } from "../src/lib/guardrails";

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

const DEMO_USERS: Array<{
  email: string;
  name: string;
  city: string;
  address: string;
  diet: DietType;
  allergens: string[];
  budget: number;
  fixedToken: string;
}> = [
  {
    email: "aarav.veg@twiggy.demo",
    name: "Aarav (Veg + Peanut Allergy)",
    city: "Bengaluru",
    address: "Indiranagar 100ft Rd, Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    budget: 500,
    fixedToken: "tg_demo_veg_peanut_bengaluru",
  },
  {
    email: "meera.jain@twiggy.demo",
    name: "Meera (Strict Jain)",
    city: "Mumbai",
    address: "Bandra West, Mumbai",
    diet: "jain",
    allergens: [],
    budget: 600,
    fixedToken: "tg_demo_jain_mumbai",
  },
  {
    email: "kabir.egg@twiggy.demo",
    name: "Kabir (Eggetarian)",
    city: "Delhi",
    address: "Hauz Khas, New Delhi",
    diet: "eggetarian",
    allergens: ["shellfish"],
    budget: 500,
    fixedToken: "tg_demo_egg_delhi",
  },
  {
    email: "riya.nonveg@twiggy.demo",
    name: "Riya (Non-Veg + Shellfish Allergy)",
    city: "Hyderabad",
    address: "Jubilee Hills, Hyderabad",
    diet: "nonveg",
    allergens: ["shellfish"],
    budget: 800,
    fixedToken: "tg_demo_nonveg_hyderabad",
  },
];

async function main() {
  const db = getDb();
  const dataDir = path.join(
    process.cwd(),
    "data",
    "twiggy_genie_v1"
  );

  const rawRests: RawRestaurant[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf8")
  );
  const rawDishes: RawDish[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "dishes.json"), "utf8")
  );

  console.log(`Seeding ${rawRests.length} restaurants...`);
  for (const r of rawRests) {
    await db
      .insert(restaurants)
      .values({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.open_hours,
        isOpen: r.is_open,
        priceBand: r.price_band,
      })
      .onConflictDoUpdate({
        target: restaurants.id,
        set: {
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          description: r.description,
          lat: r.lat,
          lng: r.lng,
          rating: r.rating,
          openHours: r.open_hours,
          isOpen: r.is_open,
          priceBand: r.price_band,
        },
      });
  }

  console.log(`Seeding ${rawDishes.length} dishes in batches...`);
  const batchSize = 250;
  for (let i = 0; i < rawDishes.length; i += batchSize) {
    const chunk = rawDishes.slice(i, i + batchSize).map((d) => ({
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level,
      allergens: normalizeAllergens(d.allergens),
      price: d.price,
      prepMinutes: d.prep_minutes,
      rating: d.rating,
    }));

    await db
      .insert(dishes)
      .values(chunk)
      .onConflictDoNothing({ target: dishes.id });
  }

  console.log("Seeding demo personas...");
  const demoPassHash = await bcrypt.hash("twiggy123", 8);
  for (const demo of DEMO_USERS) {
    const coords = getCityCoords(demo.city);
    const [u] = await db
      .insert(users)
      .values({
        email: demo.email,
        passwordHash: demoPassHash,
        name: demo.name,
        address: demo.address,
        city: demo.city,
        lat: coords.lat,
        lng: coords.lng,
        diet: demo.diet,
        allergens: demo.allergens,
        defaultBudget: demo.budget,
        isEvalUser: false,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          name: demo.name,
          diet: demo.diet,
          allergens: demo.allergens,
          defaultBudget: demo.budget,
        },
      })
      .returning();

    await db
      .insert(apiTokens)
      .values({
        userId: u.id,
        tokenHash: hashToken(demo.fixedToken),
        label: "demo",
      })
      .onConflictDoNothing({ target: apiTokens.tokenHash });
  }

  console.log("Seed complete!");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
