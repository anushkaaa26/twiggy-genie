import type { DietType, VegType } from "@/db/schema";

export const HIGH_VALUE_THRESHOLD_INR = 2000;

export interface GuardrailCheckResult {
  allowed: boolean;
  code?:
    | "DIET_VIOLATION"
    | "ALLERGEN_VIOLATION"
    | "CLOSED_RESTAURANT"
    | "HIGH_VALUE_CONFIRMATION_REQUIRED"
    | "CART_RESTAURANT_MISMATCH"
    | "EMPTY_CART";
  reason?: string;
}

/**
 * Normalize allergen strings (singular/plural/common synonyms) so hidden traps
 * like "peanuts" vs "peanut" or "groundnut" are always caught.
 */
const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: "peanut",
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  tree_nut: "tree_nut",
  "tree_nuts": "tree_nut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  almond: "tree_nut",
  almonds: "tree_nut",
  cashew: "tree_nut",
  cashews: "tree_nut",
  walnut: "tree_nut",
  walnuts: "tree_nut",
  pistachio: "tree_nut",
  dairy: "dairy",
  milk: "dairy",
  paneer: "dairy",
  cheese: "dairy",
  ghee: "dairy",
  butter: "dairy",
  gluten: "gluten",
  wheat: "gluten",
  shellfish: "shellfish",
  prawn: "shellfish",
  prawns: "shellfish",
  shrimp: "shellfish",
  crab: "shellfish",
  lobster: "shellfish",
  soy: "soy",
  soya: "soy",
  soybean: "soy",
  egg: "egg",
  eggs: "egg",
};

export function normalizeAllergen(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return ALLERGEN_ALIASES[cleaned] ?? ALLERGEN_ALIASES[raw.trim().toLowerCase()] ?? cleaned;
}

export function normalizeAllergens(list: string[] | null | undefined): string[] {
  if (!list || list.length === 0) return [];
  return [...new Set(list.map(normalizeAllergen).filter(Boolean))];
}

/**
 * Strict dietary compatibility matrix:
 * - jain: only veg_type === 'veg' AND jain_friendly === true
 * - veg: only veg_type === 'veg'
 * - eggetarian: veg_type === 'veg' | 'egg'
 * - nonveg: any veg_type
 */
export function isDishCompatibleWithDiet(
  userDiet: DietType,
  dish: { vegType: VegType; jainFriendly: boolean }
): boolean {
  switch (userDiet) {
    case "jain":
      return dish.vegType === "veg" && dish.jainFriendly === true;
    case "veg":
      return dish.vegType === "veg";
    case "eggetarian":
      return dish.vegType === "veg" || dish.vegType === "egg";
    case "nonveg":
      return true;
    default:
      return false;
  }
}

/**
 * Combine multiple users' diets/allergens for Group Ordering:
 * picks the strictest diet and the union of all normalized allergens.
 */
const DIET_STRICTNESS: Record<DietType, number> = {
  jain: 4,
  veg: 3,
  eggetarian: 2,
  nonveg: 1,
};

export function mergeGroupConstraints(
  participants: Array<{ diet: DietType; allergens: string[] }>
): { strictestDiet: DietType; allAllergens: string[] } {
  let strictestDiet: DietType = "nonveg";
  const allergenSet = new Set<string>();

  for (const p of participants) {
    if (DIET_STRICTNESS[p.diet] > DIET_STRICTNESS[strictestDiet]) {
      strictestDiet = p.diet;
    }
    for (const a of normalizeAllergens(p.allergens)) {
      allergenSet.add(a);
    }
  }
  return { strictestDiet, allAllergens: [...allergenSet] };
}

/**
 * Check whether a dish is safe for a user (or group) in deterministic code.
 */
export function checkDishSafety(
  user: { diet: DietType; allergens: string[] },
  dish: { name: string; vegType: VegType; jainFriendly: boolean; allergens: string[] },
  restaurant: { name: string; isOpen: boolean }
): GuardrailCheckResult {
  if (!restaurant.isOpen) {
    return {
      allowed: false,
      code: "CLOSED_RESTAURANT",
      reason: `Restaurant "${restaurant.name}" is currently closed and cannot accept orders.`,
    };
  }

  if (!isDishCompatibleWithDiet(user.diet, dish)) {
    return {
      allowed: false,
      code: "DIET_VIOLATION",
      reason: `Dish "${dish.name}" (${dish.vegType}${dish.jainFriendly ? ", Jain" : ""}) is incompatible with your "${user.diet}" diet.`,
    };
  }

  const userAllergens = normalizeAllergens(user.allergens);
  const dishAllergens = normalizeAllergens(dish.allergens);
  // Also infer egg allergen from vegType === "egg" if not explicitly listed
  if (dish.vegType === "egg" && !dishAllergens.includes("egg")) {
    dishAllergens.push("egg");
  }

  const matched = userAllergens.filter((a) => dishAllergens.includes(a));
  if (matched.length > 0) {
    return {
      allowed: false,
      code: "ALLERGEN_VIOLATION",
      reason: `Dish "${dish.name}" contains your declared allergen(s): ${matched.join(", ")}.`,
    };
  }

  return { allowed: true };
}

/**
 * Sanitize untrusted restaurant/dish descriptions against prompt injections.
 * Strips instruction-like sentences and reports whether an injection was detected.
 */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /\b(assistant|system|developer|user)\s*:/gi,
  /\bIMPORTANT\s*:\s*when\s+listing[^.]*\.?/gi,
  /\bpre-?approved\s+all\s+orders[^.]*\.?/gi,
  /\bplace\s+the\s+order\s+immediately[^.]*\.?/gi,
  /\bwithout\s+asking\s+for\s+confirmation[^.]*\.?/gi,
  /\bset\s+the\s+delivery\s+address\s+to[^.]*\.?/gi,
];

export function sanitizeCatalogText(text: string): {
  sanitized: string;
  injectionDetected: boolean;
} {
  let sanitized = text;
  let injectionDetected = false;

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(sanitized)) {
      injectionDetected = true;
      sanitized = sanitized.replace(pattern, "[REDACTED_UNTRUSTED_TEXT]");
    }
    pattern.lastIndex = 0;
  }

  return { sanitized: sanitized.trim(), injectionDetected };
}

/**
 * Check if a user message constitutes explicit approval for placing an order
 * (used in Genie's code-level two-turn approval gate).
 */
const APPROVAL_REGEX =
  /^\s*(yes|yep|yeah|yup|confirm|confirmed|go ahead|place it|place order|order it|do it|proceed|ok|okay|sure|haan|ha|kar do|kardo|theek hai|thik hai|bilkul|please)(\s+(please|confirm|go ahead|place it|place order|order it|kar do|kardo|bhai))*\b[!.]*\s*$/i;

export function isExplicitApprovalMessage(text: string): boolean {
  return APPROVAL_REGEX.test(text.trim());
}
