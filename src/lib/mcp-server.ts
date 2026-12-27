import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AuthenticatedUser } from "./auth";
import {
  addToCart,
  cancelOrder,
  CommerceError,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "./commerce";

function formatToolResult(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
    structuredContent: data as Record<string, unknown>,
  };
}

function formatToolError(err: unknown) {
  const payload =
    err instanceof CommerceError
      ? { error: true, code: err.code, message: err.message }
      : { error: true, code: "INTERNAL_ERROR", message: (err as Error).message };

  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export function createTwiggyMcpServer(user: AuthenticatedUser): McpServer {
  const server = new McpServer({
    name: "twiggy-genie-mcp",
    version: "1.0.0",
  });

  server.registerTool(
    "search_restaurants",
    {
      title: "Search Restaurants",
      description:
        "Search restaurants in Twiggy filtered by city, cuisine, spice level, max price, rating, and delivery ETA. Automatically enforces the user's diet and allergen profile.",
      inputSchema: {
        city: z.string().optional().describe("City name (defaults to user's city)"),
        cuisine: z.string().optional().describe("Cuisine type, e.g. South Indian, Biryani"),
        query: z.string().optional().describe("Dish or restaurant keyword"),
        max_eta: z.number().int().positive().optional().describe("Max delivery ETA in minutes"),
        min_rating: z.number().min(0).max(5).optional().describe("Minimum restaurant rating"),
        max_price: z.number().int().positive().optional().describe("Max dish price in INR"),
        min_spice: z.number().int().min(0).max(5).optional().describe("Minimum spice level (0-5)"),
        max_spice: z.number().int().min(0).max(5).optional().describe("Maximum spice level (0-5)"),
        open_only: z.boolean().optional().default(true).describe("Only return open restaurants"),
      },
    },
    async (args) => {
      try {
        const restaurants = await searchRestaurants(user, {
          city: args.city,
          cuisine: args.cuisine,
          query: args.query,
          maxEta: args.max_eta,
          minRating: args.min_rating,
          maxPrice: args.max_price,
          minSpice: args.min_spice,
          maxSpice: args.max_spice,
          openOnly: args.open_only,
        });
        return formatToolResult({
          city: args.city ?? user.city,
          userDiet: user.diet,
          userAllergens: user.allergens,
          count: restaurants.length,
          restaurants,
        });
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  server.registerTool(
    "get_menu",
    {
      title: "Get Restaurant Menu",
      description:
        "Get a restaurant's menu and open/closed status. Automatically filters out dishes incompatible with the user's diet or allergens unless include_unsafe=true.",
      inputSchema: {
        restaurant_id: z.string().describe("Restaurant ID (e.g. R001)"),
        query: z.string().optional().describe("Filter dishes by name"),
        max_price: z.number().int().positive().optional().describe("Max price in INR"),
        min_spice: z.number().int().min(0).max(5).optional(),
        max_spice: z.number().int().min(0).max(5).optional(),
        include_unsafe: z.boolean().optional().default(false),
      },
    },
    async (args) => {
      try {
        const menu = await getMenu(user, args.restaurant_id, {
          query: args.query,
          maxPrice: args.max_price,
          minSpice: args.min_spice,
          maxSpice: args.max_spice,
          includeUnsafe: args.include_unsafe,
        });
        return formatToolResult(menu);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  server.registerTool(
    "add_to_cart",
    {
      title: "Add Dish to Cart",
      description:
        "Add a dish to the authenticated user's cart. Enforces open restaurant, diet compatibility, and allergen safety in code.",
      inputSchema: {
        dish_id: z.string().describe("Dish ID (e.g. D0001)"),
        quantity: z.number().int().min(1).max(50).default(1),
        replace_cart: z
          .boolean()
          .optional()
          .default(false)
          .describe("Set true to replace cart if switching restaurants"),
      },
    },
    async (args) => {
      try {
        const cart = await addToCart(
          user,
          args.dish_id,
          args.quantity,
          args.replace_cart
        );
        return formatToolResult(cart);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  server.registerTool(
    "view_cart",
    {
      title: "View Cart",
      description: "View the authenticated user's current cart, subtotal, delivery fee, total, and ETA.",
      inputSchema: {},
    },
    async () => {
      try {
        const cart = await viewCart(user);
        return formatToolResult(cart);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  server.registerTool(
    "preview_order",
    {
      title: "Preview Order",
      description:
        "Validate the cart and generate a single-use, cart-bound confirmation_id required by place_order.",
      inputSchema: {},
    },
    async () => {
      try {
        const preview = await previewOrder(user);
        return formatToolResult({
          ...preview,
          confirmation_id: preview.confirmationId,
        });
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  server.registerTool(
    "place_order",
    {
      title: "Place Order",
      description:
        "Place the order using a valid, unexpired confirmation_id from preview_order. Orders above ₹2000 require high_value_confirmed=true.",
      inputSchema: {
        confirmation_id: z.string().describe("Confirmation ID returned by preview_order"),
        high_value_confirmed: z
          .boolean()
          .optional()
          .default(false)
          .describe("Required true if order total exceeds ₹2000"),
      },
    },
    async (args) => {
      try {
        const order = await placeOrder(
          user,
          args.confirmation_id,
          args.high_value_confirmed
        );
        return formatToolResult(order);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  server.registerTool(
    "track_order",
    {
      title: "Track Order",
      description: "Track the live status and timeline of an order belonging to the user.",
      inputSchema: {
        order_id: z.string().describe("Order ID (e.g. ORD-XXXXXXXX)"),
      },
    },
    async (args) => {
      try {
        const order = await trackOrder(user, args.order_id);
        return formatToolResult(order);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  server.registerTool(
    "cancel_order",
    {
      title: "Cancel Order",
      description: "Cancel an active order if it has not yet gone out for delivery.",
      inputSchema: {
        order_id: z.string().describe("Order ID (e.g. ORD-XXXXXXXX)"),
      },
    },
    async (args) => {
      try {
        const res = await cancelOrder(user, args.order_id);
        return formatToolResult(res);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  return server;
}
