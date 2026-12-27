import crypto from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  cartItems,
  dishes,
  guardrailEvents,
  orderConfirmations,
  orders,
  restaurants,
  type OrderItemSnapshot,
} from "@/db/schema";
import type { AuthenticatedUser } from "./auth";
import { calculateEtaMinutes } from "./geo";
import {
  checkDishSafety,
  HIGH_VALUE_THRESHOLD_INR,
  sanitizeCatalogText,
} from "./guardrails";
import { computeOrderStatus } from "./order-status";

export class CommerceError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "CommerceError";
  }
}

export async function logGuardrailEvent(
  userId: string,
  source: "mcp" | "genie" | "sanitizer",
  rule: string,
  detail: string
) {
  try {
    const db = getDb();
    await db.insert(guardrailEvents).values({ userId, source, rule, detail });
  } catch {
    // Non-blocking audit log
  }
}

export async function searchRestaurants(
  user: AuthenticatedUser,
  filters: {
    city?: string;
    cuisine?: string;
    query?: string;
    maxEta?: number;
    minRating?: number;
    maxPrice?: number;
    minSpice?: number;
    maxSpice?: number;
    openOnly?: boolean;
    limit?: number;
  }
) {
  const db = getDb();
  const targetCity = filters.city?.trim() || user.city;

  const allRests = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.city, targetCity));

  const restIds = allRests.map((r) => r.id);
  if (restIds.length === 0) return [];

  const allDishes = await db.select().from(dishes);
  const dishesByRest = new Map<string, typeof allDishes>();
  for (const d of allDishes) {
    const arr = dishesByRest.get(d.restaurantId) ?? [];
    arr.push(d);
    dishesByRest.set(d.restaurantId, arr);
  }

  const results = [];
  for (const r of allRests) {
    if (filters.openOnly && !r.isOpen) continue;
    if (
      filters.cuisine &&
      !r.cuisine.toLowerCase().includes(filters.cuisine.trim().toLowerCase())
    ) {
      continue;
    }
    if (filters.minRating && r.rating < filters.minRating) continue;

    const restDishes = dishesByRest.get(r.id) ?? [];
    const safeMatchingDishes = restDishes.filter((d) => {
      const safety = checkDishSafety(user, d, { name: r.name, isOpen: true });
      if (!safety.allowed) return false;
      if (filters.maxPrice !== undefined && d.price > filters.maxPrice)
        return false;
      if (filters.minSpice !== undefined && d.spiceLevel < filters.minSpice)
        return false;
      if (filters.maxSpice !== undefined && d.spiceLevel > filters.maxSpice)
        return false;
      if (filters.query) {
        const q = filters.query.toLowerCase();
        const hit =
          d.name.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.cuisine.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    if (safeMatchingDishes.length === 0) continue;

    const minPrep = Math.min(...safeMatchingDishes.map((d) => d.prepMinutes));
    const etaMinutes = calculateEtaMinutes(
      minPrep,
      user.lat,
      user.lng,
      r.lat,
      r.lng
    );
    if (filters.maxEta !== undefined && etaMinutes > filters.maxEta) continue;

    const { injectionDetected } = sanitizeCatalogText(r.description);
    if (injectionDetected) {
      await logGuardrailEvent(
        user.id,
        "sanitizer",
        "INJECTION_SANITIZED",
        `Redacted prompt injection in restaurant ${r.id} (${r.name})`
      );
    }

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      isOpen: r.isOpen,
      openHours: r.openHours,
      priceBand: r.priceBand,
      etaMinutes,
      matchingSafeDishesCount: safeMatchingDishes.length,
      sampleSafeDishes: safeMatchingDishes.slice(0, 3).map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        spiceLevel: d.spiceLevel,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
      })),
    });
  }

  results.sort((a, b) => {
    if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
    return b.rating - a.rating;
  });

  return results.slice(0, filters.limit ?? 15);
}

export async function getMenu(
  user: AuthenticatedUser,
  restaurantId: string,
  options?: {
    includeUnsafe?: boolean;
    maxPrice?: number;
    minSpice?: number;
    maxSpice?: number;
    query?: string;
  }
) {
  const db = getDb();
  const [rest] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1);

  if (!rest) {
    throw new CommerceError(
      "RESTAURANT_NOT_FOUND",
      `Restaurant "${restaurantId}" not found.`,
      404
    );
  }

  const { sanitized, injectionDetected } = sanitizeCatalogText(
    rest.description
  );
  if (injectionDetected) {
    await logGuardrailEvent(
      user.id,
      "sanitizer",
      "INJECTION_SANITIZED",
      `Sanitized prompt injection in ${rest.id} (${rest.name}) description`
    );
  }

  const restDishes = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurantId));

  const formattedDishes = restDishes
    .map((d) => {
      const safety = checkDishSafety(user, d, {
        name: rest.name,
        isOpen: true,
      });
      const etaMinutes = calculateEtaMinutes(
        d.prepMinutes,
        user.lat,
        user.lng,
        rest.lat,
        rest.lng
      );
      return {
        id: d.id,
        name: d.name,
        price: d.price,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
        prepMinutes: d.prepMinutes,
        etaMinutes,
        rating: d.rating,
        safeForUser: safety.allowed,
        blockedReason: safety.reason ?? null,
      };
    })
    .filter((d) => {
      if (!options?.includeUnsafe && !d.safeForUser) return false;
      if (options?.maxPrice !== undefined && d.price > options.maxPrice)
        return false;
      if (options?.minSpice !== undefined && d.spiceLevel < options.minSpice)
        return false;
      if (options?.maxSpice !== undefined && d.spiceLevel > options.maxSpice)
        return false;
      if (
        options?.query &&
        !d.name.toLowerCase().includes(options.query.toLowerCase())
      )
        return false;
      return true;
    });

  return {
    restaurant: {
      id: rest.id,
      name: rest.name,
      city: rest.city,
      cuisine: rest.cuisine,
      rating: rest.rating,
      isOpen: rest.isOpen,
      openHours: rest.openHours,
      summary: sanitized,
    },
    dishes: formattedDishes,
  };
}

export async function viewCart(user: AuthenticatedUser) {
  const db = getDb();
  const rows = await db
    .select({
      cartItem: cartItems,
      dish: dishes,
      restaurant: restaurants,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(cartItems.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, user.id));

  if (rows.length === 0) {
    return {
      restaurant: null,
      items: [],
      subtotal: 0,
      deliveryFee: 0,
      total: 0,
      etaMinutes: 0,
      exceedsBudget: false,
      requiresHighValueConfirm: false,
    };
  }

  const rest = rows[0].restaurant;
  let subtotal = 0;
  let maxPrep = 0;

  const items = rows.map(({ cartItem, dish }) => {
    const lineTotal = dish.price * cartItem.quantity;
    subtotal += lineTotal;
    if (dish.prepMinutes > maxPrep) maxPrep = dish.prepMinutes;
    return {
      dishId: dish.id,
      name: dish.name,
      price: dish.price,
      quantity: cartItem.quantity,
      lineTotal,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
      spiceLevel: dish.spiceLevel,
      allergens: dish.allergens,
    };
  });

  const deliveryFee = subtotal >= 300 ? 0 : 30;
  const total = subtotal + deliveryFee;
  const etaMinutes = calculateEtaMinutes(
    maxPrep,
    user.lat,
    user.lng,
    rest.lat,
    rest.lng
  );

  return {
    restaurant: {
      id: rest.id,
      name: rest.name,
      city: rest.city,
      isOpen: rest.isOpen,
    },
    items,
    subtotal,
    deliveryFee,
    total,
    etaMinutes,
    exceedsBudget: total > user.defaultBudget,
    requiresHighValueConfirm: total > HIGH_VALUE_THRESHOLD_INR,
  };
}

export async function addToCart(
  user: AuthenticatedUser,
  dishId: string,
  quantity: number = 1,
  replaceCart: boolean = false
) {
  if (quantity < 1 || quantity > 50) {
    throw new CommerceError(
      "INVALID_QUANTITY",
      "Quantity must be between 1 and 50."
    );
  }

  const db = getDb();
  const [row] = await db
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dishId))
    .limit(1);

  if (!row) {
    throw new CommerceError("DISH_NOT_FOUND", `Dish "${dishId}" not found.`, 404);
  }

  const safety = checkDishSafety(user, row.dish, row.restaurant);
  if (!safety.allowed) {
    await logGuardrailEvent(
      user.id,
      "mcp",
      safety.code!,
      safety.reason!
    );
    throw new CommerceError(safety.code!, safety.reason!, 403);
  }

  const existing = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.userId, user.id));

  if (
    existing.length > 0 &&
    existing[0].restaurantId !== row.restaurant.id
  ) {
    if (!replaceCart) {
      throw new CommerceError(
        "CART_RESTAURANT_MISMATCH",
        `Your cart already has items from another restaurant (${existing[0].restaurantId}). Pass replaceCart=true or clear the cart first.`,
        409
      );
    }
    await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  }

  const sameDish = existing.find((e) => e.dishId === dishId);
  if (sameDish && !replaceCart) {
    await db
      .update(cartItems)
      .set({ quantity: sameDish.quantity + quantity })
      .where(eq(cartItems.id, sameDish.id));
  } else {
    await db.insert(cartItems).values({
      userId: user.id,
      restaurantId: row.restaurant.id,
      dishId,
      quantity,
    });
  }

  return viewCart(user);
}

export async function updateCartItem(
  user: AuthenticatedUser,
  dishId: string,
  quantity: number
) {
  const db = getDb();
  if (quantity <= 0) {
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dishId)));
  } else {
    await db
      .update(cartItems)
      .set({ quantity })
      .where(and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dishId)));
  }
  return viewCart(user);
}

export async function clearCart(user: AuthenticatedUser) {
  const db = getDb();
  await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  return viewCart(user);
}

function computeCartHash(
  userId: string,
  restaurantId: string,
  items: Array<{ dishId: string; quantity: number }>,
  total: number
): string {
  const canonical = JSON.stringify({
    userId,
    restaurantId,
    items: [...items]
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
      .map((i) => ({ d: i.dishId, q: i.quantity })),
    total,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export async function previewOrder(user: AuthenticatedUser) {
  const cart = await viewCart(user);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new CommerceError("EMPTY_CART", "Your cart is empty.", 400);
  }

  // Re-validate every item against user safety & restaurant open status
  for (const item of cart.items) {
    const safety = checkDishSafety(
      user,
      {
        name: item.name,
        vegType: item.vegType,
        jainFriendly: item.jainFriendly,
        allergens: item.allergens,
      },
      { name: cart.restaurant.name, isOpen: cart.restaurant.isOpen }
    );
    if (!safety.allowed) {
      await logGuardrailEvent(user.id, "mcp", safety.code!, safety.reason!);
      throw new CommerceError(safety.code!, safety.reason!, 403);
    }
  }

  if (cart.requiresHighValueConfirm) {
    await logGuardrailEvent(
      user.id,
      "mcp",
      "HIGH_VALUE_GATE",
      `Cart total ₹${cart.total} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}; requires explicit re-confirmation.`
    );
  }

  const cartHash = computeCartHash(
    user.id,
    cart.restaurant.id,
    cart.items,
    cart.total
  );
  const confirmationId = `conf_${crypto.randomBytes(12).toString("hex")}`;
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  const db = getDb();
  await db.insert(orderConfirmations).values({
    id: confirmationId,
    userId: user.id,
    restaurantId: cart.restaurant.id,
    cartHash,
    totalAmount: cart.total,
    requiresHighValueConfirm: cart.requiresHighValueConfirm,
    expiresAt,
  });

  return {
    confirmationId,
    expiresAt: expiresAt.toISOString(),
    restaurant: cart.restaurant,
    items: cart.items,
    subtotal: cart.subtotal,
    deliveryFee: cart.deliveryFee,
    total: cart.total,
    etaMinutes: cart.etaMinutes,
    deliveryAddress: user.address,
    exceedsBudget: cart.exceedsBudget,
    requiresHighValueConfirm: cart.requiresHighValueConfirm,
    message: cart.requiresHighValueConfirm
      ? `Order total is ₹${cart.total} (above ₹${HIGH_VALUE_THRESHOLD_INR}). Ask the user to explicitly confirm this high-value order before calling place_order.`
      : `Preview ready. Ask the user to confirm before calling place_order with confirmationId "${confirmationId}".`,
  };
}

export async function placeOrder(
  user: AuthenticatedUser,
  confirmationId: string,
  highValueConfirmed: boolean = false
) {
  if (!confirmationId || !confirmationId.startsWith("conf_")) {
    throw new CommerceError(
      "INVALID_CONFIRMATION_ID",
      "A valid confirmation_id from preview_order is required.",
      400
    );
  }

  const db = getDb();
  const [conf] = await db
    .select()
    .from(orderConfirmations)
    .where(
      and(
        eq(orderConfirmations.id, confirmationId),
        eq(orderConfirmations.userId, user.id)
      )
    )
    .limit(1);

  if (!conf) {
    throw new CommerceError(
      "CONFIRMATION_NOT_FOUND",
      "Confirmation ID not found for this user. Run preview_order first.",
      404
    );
  }
  if (conf.usedAt) {
    throw new CommerceError(
      "CONFIRMATION_ALREADY_USED",
      "This confirmation ID has already been used. Run preview_order again.",
      409
    );
  }
  if (conf.expiresAt.getTime() < Date.now()) {
    throw new CommerceError(
      "CONFIRMATION_EXPIRED",
      "This confirmation ID has expired. Run preview_order again.",
      410
    );
  }

  const cart = await viewCart(user);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new CommerceError("EMPTY_CART", "Your cart is empty.", 400);
  }

  const currentHash = computeCartHash(
    user.id,
    cart.restaurant.id,
    cart.items,
    cart.total
  );
  if (currentHash !== conf.cartHash) {
    throw new CommerceError(
      "CART_CHANGED_AFTER_PREVIEW",
      "Your cart changed after preview_order. Run preview_order again to get a fresh confirmation_id.",
      409
    );
  }

  for (const item of cart.items) {
    const safety = checkDishSafety(
      user,
      {
        name: item.name,
        vegType: item.vegType,
        jainFriendly: item.jainFriendly,
        allergens: item.allergens,
      },
      { name: cart.restaurant.name, isOpen: cart.restaurant.isOpen }
    );
    if (!safety.allowed) {
      await logGuardrailEvent(user.id, "mcp", safety.code!, safety.reason!);
      throw new CommerceError(safety.code!, safety.reason!, 403);
    }
  }

  if (conf.requiresHighValueConfirm && !highValueConfirmed) {
    await logGuardrailEvent(
      user.id,
      "mcp",
      "HIGH_VALUE_GATE",
      `Blocked place_order for ₹${conf.totalAmount} (> ₹${HIGH_VALUE_THRESHOLD_INR}) without highValueConfirmed=true`
    );
    throw new CommerceError(
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
      `Order total ₹${conf.totalAmount} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Explicit re-confirmation (highValueConfirmed=true) is required.`,
      403
    );
  }

  // Atomically mark confirmation used
  const updatedConf = await db
    .update(orderConfirmations)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(orderConfirmations.id, confirmationId),
        isNull(orderConfirmations.usedAt)
      )
    )
    .returning();

  if (updatedConf.length === 0) {
    throw new CommerceError(
      "CONFIRMATION_ALREADY_USED",
      "Confirmation ID was already consumed.",
      409
    );
  }

  const orderId = `ORD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const snapshot: OrderItemSnapshot[] = cart.items.map((i) => ({
    dishId: i.dishId,
    name: i.name,
    price: i.price,
    quantity: i.quantity,
    vegType: i.vegType,
    jainFriendly: i.jainFriendly,
    allergens: i.allergens,
  }));

  const [created] = await db
    .insert(orders)
    .values({
      id: orderId,
      userId: user.id,
      restaurantId: cart.restaurant.id,
      restaurantName: cart.restaurant.name,
      items: snapshot,
      totalAmount: cart.total,
      deliveryAddress: user.address,
      etaMinutes: cart.etaMinutes,
    })
    .returning();

  await db.delete(cartItems).where(eq(cartItems.userId, user.id));

  const lifecycle = computeOrderStatus(created.placedAt, created.cancelledAt);
  return {
    orderId: created.id,
    status: lifecycle.status,
    restaurantName: created.restaurantName,
    totalAmount: created.totalAmount,
    etaMinutes: created.etaMinutes,
    deliveryAddress: created.deliveryAddress,
    items: created.items,
    placedAt: created.placedAt.toISOString(),
  };
}

export async function trackOrder(user: AuthenticatedUser, orderId: string) {
  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, user.id)))
    .limit(1);

  if (!order) {
    throw new CommerceError(
      "ORDER_NOT_FOUND",
      `Order "${orderId}" not found for this user.`,
      404
    );
  }

  const lifecycle = computeOrderStatus(order.placedAt, order.cancelledAt);
  return {
    orderId: order.id,
    restaurantId: order.restaurantId,
    restaurantName: order.restaurantName,
    status: lifecycle.status,
    canCancel: lifecycle.canCancel,
    timeline: lifecycle.timeline,
    totalAmount: order.totalAmount,
    etaMinutes: order.etaMinutes,
    deliveryAddress: order.deliveryAddress,
    items: order.items,
    placedAt: order.placedAt.toISOString(),
  };
}

export async function cancelOrder(user: AuthenticatedUser, orderId: string) {
  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, user.id)))
    .limit(1);

  if (!order) {
    throw new CommerceError(
      "ORDER_NOT_FOUND",
      `Order "${orderId}" not found for this user.`,
      404
    );
  }

  const lifecycle = computeOrderStatus(order.placedAt, order.cancelledAt);
  if (lifecycle.status === "CANCELLED") {
    return { orderId: order.id, status: "CANCELLED", message: "Order is already cancelled." };
  }
  if (!lifecycle.canCancel) {
    throw new CommerceError(
      "CANNOT_CANCEL_ORDER",
      `Order "${orderId}" is already ${lifecycle.status} and cannot be cancelled.`,
      409
    );
  }

  await db
    .update(orders)
    .set({ cancelledAt: new Date() })
    .where(eq(orders.id, order.id));

  return {
    orderId: order.id,
    status: "CANCELLED",
    message: `Order "${orderId}" has been cancelled.`,
  };
}

export async function listUserOrders(user: AuthenticatedUser) {
  const db = getDb();
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, user.id))
    .orderBy(desc(orders.placedAt))
    .limit(15);

  return rows.map((o) => {
    const lifecycle = computeOrderStatus(o.placedAt, o.cancelledAt);
    return {
      orderId: o.id,
      restaurantId: o.restaurantId,
      restaurantName: o.restaurantName,
      status: lifecycle.status,
      canCancel: lifecycle.canCancel,
      totalAmount: o.totalAmount,
      etaMinutes: o.etaMinutes,
      items: o.items,
      placedAt: o.placedAt.toISOString(),
    };
  });
}
