"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  LogIn,
  MapPin,
  Mic,
  MicOff,
  Package,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Trash2,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";
import { FoodDoodles } from "@/components/FoodDoodles";
import {
  OrderTrackerCard,
  type TrackedOrder,
} from "@/components/OrderTrackerCard";

interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  defaultBudget: number;
}

interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  isOpen: boolean;
  etaMinutes: number;
  matchingSafeDishesCount: number;
}

interface MenuDish {
  id: string;
  name: string;
  price: number;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  etaMinutes: number;
  rating: number;
}

interface CartState {
  restaurant: { id: string; name: string; city: string; isOpen: boolean } | null;
  items: Array<{
    dishId: string;
    name: string;
    price: number;
    quantity: number;
    lineTotal: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  etaMinutes: number;
  exceedsBudget: boolean;
  requiresHighValueConfirm: boolean;
}

interface GuardrailEvent {
  id: string;
  source: string;
  rule: string;
  detail: string;
  createdAt: string;
}

const DEMO_PERSONAS = [
  { label: "Veg + No Peanut", token: "tg_demo_veg_peanut_bengaluru" },
  { label: "Strict Jain", token: "tg_demo_jain_mumbai" },
  { label: "Eggetarian", token: "tg_demo_egg_delhi" },
  { label: "Non-Veg + No Shellfish", token: "tg_demo_nonveg_hyderabad" },
];

const CATEGORIES = [
  {
    name: "South Indian",
    cuisine: "South Indian",
    img: "/images/food-south-indian.jpg",
    badge: "Crispy & Light",
  },
  {
    name: "Biryani",
    cuisine: "Biryani",
    img: "/images/food-biryani.jpg",
    badge: "Aromatic",
  },
  {
    name: "North Indian",
    cuisine: "North Indian",
    img: "/images/food-north-indian.jpg",
    badge: "Rich Curries",
  },
  {
    name: "Street Food",
    cuisine: "Street Food",
    img: "/images/food-chaat.jpg",
    badge: "Tangy Chaat",
  },
  {
    name: "Desserts",
    cuisine: "Desserts",
    img: "/images/food-dessert.jpg",
    badge: "Sweet Treats",
  },
];

function getCuisineImage(cuisine: string): string {
  const c = cuisine.toLowerCase();
  if (c.includes("biryani")) return "/images/food-biryani.jpg";
  if (c.includes("north")) return "/images/food-north-indian.jpg";
  if (c.includes("south")) return "/images/food-south-indian.jpg";
  if (c.includes("street") || c.includes("chaat")) return "/images/food-chaat.jpg";
  if (c.includes("dessert") || c.includes("sweet")) return "/images/food-dessert.jpg";
  return "/images/hero-feast.jpg";
}

const QUICK_PROMPTS = [
  "Spicy under ₹300 in 30m",
  "Veg & spicy mangwao",
  "Dosa House 41 test",
  "10 paneer biryanis",
];

export default function GenieHomePage() {
  const [token, setToken] = useState<string>("");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartState | null>(null);
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [guardrails, setGuardrails] = useState<GuardrailEvent[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [selectedRest, setSelectedRest] = useState<RestaurantSummary | null>(null);
  const [menuDishes, setMenuDishes] = useState<MenuDish[]>([]);
  const [cuisineFilter, setCuisineFilter] = useState<string>("");
  const [menuSearch, setMenuSearch] = useState<string>("");
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<"discover" | "tracking" | "safety">(
    "discover"
  );
  const [rightTab, setRightTab] = useState<"chat" | "cart">("chat");
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [groupLink, setGroupLink] = useState<string | null>(null);
  const [dbMissing, setDbMissing] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const authHeaders = useCallback(
    (): Record<string, string> =>
      token ? { Authorization: `Bearer ${token}` } : {},
    [token]
  );

  const refreshSidePanels = useCallback(async () => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    const [cartRes, ordersRes, guardRes] = await Promise.all([
      fetch("/api/cart", { headers }),
      fetch("/api/orders", { headers }),
      fetch("/api/guardrails", { headers }),
    ]);
    if (cartRes.ok) setCart(await cartRes.json());
    if (ordersRes.ok) {
      const o = await ordersRes.json();
      setOrders(o.orders ?? []);
    }
    if (guardRes.ok) {
      const g = await guardRes.json();
      setGuardrails(g.events ?? []);
    }
  }, [token]);

  const loadRestaurants = useCallback(
    async (cuisine?: string, query?: string) => {
      if (!token) return;
      const params = new URLSearchParams({ openOnly: "true" });
      if (cuisine) params.set("cuisine", cuisine);
      if (query) params.set("query", query);
      const res = await fetch(`/api/restaurants?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setRestaurants((json.restaurants ?? []).slice(0, 8));
      }
    },
    [token]
  );

  const openRestaurantMenu = async (rest: RestaurantSummary) => {
    setSelectedRest(rest);
    const res = await fetch(`/api/restaurants/${rest.id}/menu`, {
      headers: authHeaders(),
    });
    if (res.ok) {
      const json = await res.json();
      setMenuDishes((json.dishes ?? []).slice(0, 10));
    }
  };

  const quickAddDish = async (dishId: string) => {
    setCartNotice(null);
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ dishId, quantity: 1 }),
    });
    const json = await res.json();
    if (!res.ok) {
      if (json.code === "CART_RESTAURANT_MISMATCH") {
        const retry = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify({ dishId, quantity: 1, replaceCart: true }),
        });
        if (retry.ok) {
          setCartNotice("Switched kitchen & added dish!");
          refreshSidePanels();
          setRightTab("cart");
          return;
        }
      }
      setCartNotice(json.error || "Could not add dish");
      refreshSidePanels();
      return;
    }
    setCartNotice("Added to your Bento Cart!");
    refreshSidePanels();
    setRightTab("cart");
  };

  const activateToken = useCallback(async (rawToken: string) => {
    localStorage.setItem("tg_token", rawToken);
    document.cookie = `tg_token=${encodeURIComponent(rawToken)}; path=/; max-age=604800; SameSite=Lax`;
    setToken(rawToken);
    setSelectedRest(null);
    setMenuDishes([]);
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      setDbMissing(false);
    } else if (res.status === 503) {
      const data = await res.json().catch(() => ({}));
      if (data.dbMissing) setDbMissing(true);
    }
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("tg_token");
    if (saved) {
      activateToken(saved);
    } else {
      activateToken(DEMO_PERSONAS[0].token);
    }
  }, [activateToken]);

  useEffect(() => {
    if (token) {
      refreshSidePanels();
      loadRestaurants(cuisineFilter, menuSearch);
    }
  }, [token, refreshSidePanels, loadRestaurants, cuisineFilter, menuSearch]);

  const activeOrder = orders.find(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
  );

  useEffect(() => {
    if (!activeOrder?.orderId || !token) return;
    const es = new EventSource(`/api/orders/${activeOrder.orderId}/stream`);
    es.onmessage = (evt) => {
      try {
        const updated = JSON.parse(evt.data);
        if (updated.orderId) {
          setOrders((prev) =>
            prev.map((o) => (o.orderId === updated.orderId ? updated : o))
          );
        }
      } catch {
        // ignore parse errors
      }
    };
    return () => es.close();
  }, [activeOrder?.orderId, token]);

  const {
    messages,
    input,
    handleInputChange,
    handleSubmit,
    append,
    isLoading,
    setMessages,
    error: chatError,
  } = useChat({
    api: "/api/chat",
    headers: authHeaders(),
    onFinish: (msg) => {
      refreshSidePanels();
      if (voiceOut && typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(msg.content.slice(0, 300));
        window.speechSynthesis.speak(utter);
      }
    },
  });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!isLoading && token && messages.length > 0) {
      refreshSidePanels();
    }
  }, [isLoading, token, messages.length, refreshSidePanels]);

  const startVoiceInput = () => {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert("Voice recognition is not supported in this browser.");
      return;
    }
    const recognition = new (SpeechRec as new () => {
      lang: string;
      start: () => void;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
    })();
    recognition.lang = "en-IN";
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setRightTab("chat");
      append({ role: "user", content: transcript });
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const createGroupOrder = async () => {
    const res = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      const json = await res.json();
      setGroupLink(json.sharePath);
    }
  };

  const updateQty = async (dishId: string, quantity: number) => {
    await fetch("/api/cart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ dishId, quantity }),
    });
    refreshSidePanels();
  };

  const placeDirectOrder = async () => {
    setCartNotice(null);
    const prevRes = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ action: "preview" }),
    });
    const prevJson = await prevRes.json();
    if (!prevRes.ok) {
      setCartNotice(prevJson.error || "Preview failed");
      return;
    }
    const ok = window.confirm(
      `Confirm order from ${prevJson.restaurant?.name} for ₹${prevJson.total} (ETA ~${prevJson.etaMinutes} mins)?`
    );
    if (!ok) return;

    const placeRes = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({
        action: "place",
        confirmationId: prevJson.confirmationId,
        highValueConfirmed: prevJson.requiresHighValueConfirm,
      }),
    });
    if (placeRes.ok) {
      setCartNotice("Order placed! Switching to Live Tracking...");
      await refreshSidePanels();
      setActiveNav("tracking");
    } else {
      const err = await placeRes.json();
      setCartNotice(err.error || "Order failed");
    }
  };

  const cancelActiveOrder = async (orderId: string) => {
    await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ action: "cancel", orderId }),
    });
    refreshSidePanels();
  };

  const firstName = user?.name?.split(" ")[0] ?? "Foodie";

  return (
    <div className="relative flex min-h-screen lg:h-screen w-full max-w-full flex-col bg-[#FDFBF7] text-slate-900 overflow-hidden">
      {/* Soft Gen-Z Pastel Aura Blobs */}
      <div aria-hidden="true" className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full bg-pink-200/35 blur-3xl z-0" />
      <div aria-hidden="true" className="pointer-events-none fixed top-1/3 right-12 h-80 w-80 rounded-full bg-emerald-200/30 blur-3xl z-0" />
      <div aria-hidden="true" className="pointer-events-none fixed -bottom-24 left-1/3 h-80 w-80 rounded-full bg-violet-200/30 blur-3xl z-0" />
      <FoodDoodles />

      {/* TOP TACTILE PORCELAIN PILL NAVIGATION BAR */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 bg-white/85 backdrop-blur-md px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-pink-200/70 bg-gradient-to-br from-[#FFF1F5] to-[#ECFDF5] text-emerald-600 shadow-xs">
            <UtensilsCrossed className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                twiggy genie
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-[10px] font-bold text-pink-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" />
                mcp live
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              zero ick, 100% allergy-safe bites
            </p>
          </div>
        </div>

        {/* Center Tactile Pill Dock */}
        <nav className="flex items-center gap-1 rounded-full border border-slate-200/90 bg-[#EEF0F6] p-1 shadow-[inset_0_1px_3px_rgba(15,23,42,0.07)]">
          {(
            [
              { id: "discover", label: "Explore Food", icon: Compass },
              {
                id: "tracking",
                label: `Tracking${orders.length ? ` (${orders.length})` : ""}`,
                icon: Package,
              },
              {
                id: "safety",
                label: `Safety${guardrails.length ? ` (${guardrails.length})` : ""}`,
                icon: ShieldCheck,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeNav === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveNav(tab.id)}
                className={`relative flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-white text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.08),inset_0_1px_0_#FFFFFF]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    isActive ? "text-emerald-600" : "text-slate-400"
                  }`}
                />
                <span>{tab.label}</span>
                {isActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" />
                )}
              </button>
            );
          })}
          <button
            onClick={createGroupOrder}
            className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
          >
            <Users className="h-3.5 w-3.5 text-slate-400" /> Group
          </button>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {groupLink && (
            <a
              href={groupLink}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 underline"
            >
              Open Group
            </a>
          )}
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_2px_6px_rgba(15,23,42,0.05)] transition"
          >
            <LogIn className="h-3.5 w-3.5 text-emerald-600" /> Login / Eval
          </Link>
        </div>
      </header>

      {/* MAIN 3-COLUMN WORKSPACE: LEFT PROFILE | CENTER FOOD DISCOVERY | RIGHT GENIE COPILOT + CART */}
      <div className="relative z-10 flex flex-1 flex-col lg:flex-row overflow-hidden">
        {/* 1. LEFT PROFILE & PERSONA SIDEBAR */}
        <aside className="flex w-full lg:w-60 shrink-0 flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200/70 bg-white/80 backdrop-blur-sm p-4">
          <div className="space-y-4">
            <div className="rounded-3xl border border-pink-100 bg-gradient-to-br from-[#FFF5F8] via-white to-[#F2FBF6] p-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">
                  hey {firstName.toLowerCase()}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {user?.diet ?? "veg"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600">
                  <MapPin className="h-3 w-3 text-emerald-600" /> {user?.city ?? "Bengaluru"}
                </span>
                <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600">
                  ₹{user?.defaultBudget ?? 500}
                </span>
                <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                  No: {user?.allergens?.length ? user.allergens.join(", ") : "None"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Switch Persona
              </p>
              <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-[#EFF1F6] p-1.5 shadow-inner">
                {DEMO_PERSONAS.map((p) => {
                  const active = token === p.token;
                  return (
                    <button
                      key={p.token}
                      onClick={() => {
                        setMessages([]);
                        activateToken(p.token);
                      }}
                      className={`flex w-full items-center justify-between rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-white text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.08)]"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <span className="truncate">{p.label}</span>
                      {active && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            onClick={() => setActiveNav("safety")}
            className="mt-4 flex items-center justify-between rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs transition"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Safety Audit
            </span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              {guardrails.length}
            </span>
          </button>
        </aside>

        {/* 2. CENTER MAIN STAGE: REAL FOOD OPTIONS, PHOTOS, KITCHENS & MENUS */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {activeNav === "tracking" && (
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Live Order Tracking</h2>
                  <p className="text-xs text-slate-500">
                    Real-time SSE updates powered by our stateless timestamp lifecycle simulator.
                  </p>
                </div>
                <button
                  onClick={() => setActiveNav("discover")}
                  className="rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
                >
                  + Explore Food
                </button>
              </div>
              {orders.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                  <Package className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="text-sm font-semibold text-slate-700">No active orders yet</p>
                  <p className="text-xs text-slate-400">
                    Add a dish from the menu or ask Genie on the right to place an order!
                  </p>
                </div>
              ) : (
                orders.map((o) => (
                  <OrderTrackerCard
                    key={o.orderId}
                    order={o}
                    onCancel={cancelActiveOrder}
                  />
                ))
              )}
            </div>
          )}

          {activeNav === "safety" && (
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-emerald-600" />
                  Code-Level Guardrail & Security Audit
                </h2>
                <p className="text-xs text-slate-500">
                  Every diet check, allergen block, ₹2,000+ gate, and prompt-injection sanitization is enforced in TypeScript code.
                </p>
              </div>
              {guardrails.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
                  No security blocks triggered in this session yet. Try an allergen trap or prompt-injected restaurant!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {guardrails.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-emerald-700">
                          {g.rule}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          {g.source}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">{g.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeNav === "discover" && (
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {dbMissing && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                  <strong>Database not connected yet:</strong> Add <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">DATABASE_URL</code> to <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.local</code>.
                </div>
              )}

              {activeOrder && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-900">
                    Live Order {activeOrder.orderId}: {activeOrder.status.replace(/_/g, " ")} · {activeOrder.restaurantName}
                  </span>
                  <button
                    onClick={() => setActiveNav("tracking")}
                    className="rounded-full bg-white border border-emerald-200 px-3 py-1 font-semibold text-emerald-700 shadow-2xs hover:bg-emerald-100"
                  >
                    Track Live →
                  </button>
                </div>
              )}

              {/* Real Editorial Food Hero Banner with Gen-Z Stickers */}
              <div className="relative overflow-hidden rounded-[2rem] border border-pink-200/70 bg-gradient-to-br from-[#FFF5F8] via-white to-[#F2FBF6] shadow-[0_14px_36px_rgba(236,72,153,0.08)]">
                <div className="grid md:grid-cols-12 items-center">
                  <div className="p-6 space-y-3 md:col-span-7">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                        <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                        100% safe for {user?.diet ?? "veg"} · {user?.city ?? "Bengaluru"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-1 text-[10px] font-bold text-pink-700">
                        <ShieldCheck className="h-3 w-3" /> allergen-free verified
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
                      main character cravings, delivered
                    </h2>
                    <div className="relative max-w-md pt-1">
                      <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-pink-400" />
                      <input
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        placeholder="search dosa, biryani, chaat, or vibe..."
                        className="w-full rounded-full border border-pink-200/80 bg-white pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-pink-400 focus:outline-none shadow-2xs"
                      />
                    </div>
                  </div>
                  <div className="h-44 md:h-52 md:col-span-5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/hero-feast.jpg"
                      alt="Indian Feast"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Cuisine Categories with Real Photos */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    What are you craving?
                  </h3>
                  {cuisineFilter && (
                    <button
                      onClick={() => setCuisineFilter("")}
                      className="text-xs font-semibold text-emerald-600 hover:underline"
                    >
                      Clear filter
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {CATEGORIES.map((cat) => {
                    const selected = cuisineFilter === cat.cuisine;
                    return (
                      <button
                        key={cat.name}
                        onClick={() =>
                          setCuisineFilter(selected ? "" : cat.cuisine)
                        }
                        className={`group overflow-hidden rounded-2xl border bg-white p-2 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${
                          selected
                            ? "border-emerald-500 ring-2 ring-emerald-500/30"
                            : "border-slate-200/80"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={cat.img}
                          alt={cat.name}
                          className="h-20 w-full rounded-xl object-cover mb-2 group-hover:scale-[1.04] transition"
                        />
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {cat.name}
                        </div>
                        <div className="text-[10px] text-slate-500">{cat.badge}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Expanded Safe Menu Modal/Card when a Restaurant is clicked */}
              {selectedRest && menuDishes.length > 0 && (
                <div className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-md space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getCuisineImage(selectedRest.cuisine)}
                        alt={selectedRest.name}
                        className="h-12 w-12 rounded-2xl object-cover border border-slate-200"
                      />
                      <div>
                        <h4 className="text-base font-extrabold text-slate-900">
                          {selectedRest.name}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {selectedRest.cuisine} · Safe Menu for {user?.diet} (No{" "}
                          {user?.allergens?.length
                            ? user.allergens.join(", ")
                            : "allergens"}
                          )
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedRest(null)}
                      className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Close Menu
                    </button>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {menuDishes.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-bold text-slate-900">
                            {d.name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-bold text-slate-800">₹{d.price}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5">
                              <Flame className="h-3 w-3 text-rose-500" />
                              {d.spiceLevel}/5
                            </span>
                            {d.jainFriendly && (
                              <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700 font-bold">
                                Jain
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => quickAddDish(d.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-white shrink-0 transition"
                        >
                          <Plus className="h-3 w-3 text-emerald-400" /> Add
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Real Photorealistic Restaurant Cards Grid */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Store className="h-3.5 w-3.5 text-emerald-600" />
                  Open Safe Kitchens in {user?.city ?? "Bengaluru"}
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  {restaurants.map((r) => {
                    const isSelected = selectedRest?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        onClick={() => openRestaurantMenu(r)}
                        className={`group overflow-hidden rounded-3xl border bg-white text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
                          isSelected
                            ? "border-emerald-500 ring-2 ring-emerald-500/25"
                            : "border-slate-200/80"
                        }`}
                      >
                        <div className="relative h-32 w-full overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getCuisineImage(r.cuisine)}
                            alt={r.name}
                            className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-slate-900 shadow-xs">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {r.rating}
                          </div>
                          <div className="absolute bottom-2.5 left-2.5 rounded-full bg-slate-900/80 backdrop-blur-xs px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            ~{r.etaMinutes} mins
                          </div>
                        </div>
                        <div className="p-3.5 flex items-center justify-between">
                          <div className="min-w-0 pr-2">
                            <div className="truncate text-sm font-bold text-slate-900">
                              {r.name}
                            </div>
                            <div className="text-xs text-slate-500">
                              {r.cuisine} · {r.matchingSafeDishesCount} safe dishes
                            </div>
                          </div>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                            Menu →
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* 3. RIGHT SCROLLABLE SIDE PANEL: GENIE CHATBOT + BENTO CART */}
        <aside className="flex w-full lg:w-[360px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200/70 bg-white/90 backdrop-blur-sm overflow-hidden">
          {/* Tactile Pill Switcher: Genie Chat vs Bento Cart */}
          <div className="border-b border-slate-200/70 p-3 bg-[#FAFBFD]">
            <div className="grid grid-cols-2 rounded-full border border-slate-200/90 bg-[#EEF0F6] p-1 shadow-inner">
              <button
                onClick={() => setRightTab("chat")}
                className={`flex items-center justify-center gap-2 rounded-full py-1.5 text-xs font-semibold transition ${
                  rightTab === "chat"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Bot className="h-3.5 w-3.5 text-emerald-600" />
                Genie Assistant
                {rightTab === "chat" && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
              <button
                onClick={() => setRightTab("cart")}
                className={`flex items-center justify-center gap-2 rounded-full py-1.5 text-xs font-semibold transition ${
                  rightTab === "cart"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <ShoppingBag className="h-3.5 w-3.5 text-emerald-600" />
                Bento Cart ({cart?.items.length ?? 0})
                {rightTab === "cart" && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
            </div>
          </div>

          {/* RIGHT TAB 1: SCROLLABLE GENIE CHATBOT */}
          {rightTab === "chat" && (
            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 && (
                  <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                      Ask Genie to order for you
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Chat in English or Hinglish. Genie uses `/mcp` tools and
                      always previews before placing an order.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PROMPTS.map((q) => (
                        <button
                          key={q}
                          onClick={() => append({ role: "user", content: q })}
                          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 text-left"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1.5 ${
                      m.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    {m.toolInvocations && m.toolInvocations.length > 0 && (
                      <div className="w-full space-y-1">
                        {m.toolInvocations.map((inv) => {
                          const isOpen = !!expandedTools[inv.toolCallId];
                          const isPreview =
                            inv.toolName === "preview_order" &&
                            inv.state === "result";
                          return (
                            <div
                              key={inv.toolCallId}
                              className="overflow-hidden rounded-xl border border-slate-200 bg-white text-[11px]"
                            >
                              <button
                                onClick={() =>
                                  setExpandedTools((prev) => ({
                                    ...prev,
                                    [inv.toolCallId]: !prev[inv.toolCallId],
                                  }))
                                }
                                className="flex w-full items-center justify-between px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50"
                              >
                                <span className="inline-flex items-center gap-1.5 font-mono font-medium">
                                  <Wrench className="h-3 w-3 text-emerald-600" />
                                  {inv.toolName}
                                </span>
                                {isOpen ? (
                                  <ChevronDown className="h-3 w-3 text-slate-400" />
                                ) : (
                                  <ChevronRight className="h-3 w-3 text-slate-400" />
                                )}
                              </button>
                              {isOpen && (
                                <pre className="max-h-36 overflow-auto border-t border-slate-100 bg-slate-50 p-2.5 text-[10px] text-slate-700">
                                  {JSON.stringify(
                                    {
                                      args: inv.args,
                                      result:
                                        inv.state === "result" ? inv.result : "pending",
                                    },
                                    null,
                                    2
                                  )}
                                </pre>
                              )}
                              {isPreview && (
                                <div className="flex items-center justify-between border-t border-emerald-100 bg-emerald-50 px-3 py-2">
                                  <span className="font-medium text-emerald-900">
                                    Ready to order
                                  </span>
                                  <button
                                    onClick={() =>
                                      append({ role: "user", content: "Yes, confirm order" })
                                    }
                                    className="rounded-full bg-slate-900 hover:bg-slate-800 px-3 py-1 text-[11px] font-semibold text-white"
                                  >
                                    Yes, Place Order
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {m.content && (
                      <div
                        className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          m.role === "user"
                            ? "bg-slate-900 text-white"
                            : "border border-slate-200 bg-[#F8FAFC] text-slate-800"
                        }`}
                      >
                        {m.content}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={chatEndRef} />
                {chatError && (
                  <div className="break-words rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    <strong>Error:</strong> {chatError.message}
                  </div>
                )}
              </div>

              {/* Sticky Mini Cart Bar if cart has items */}
              {cart && cart.items.length > 0 && (
                <button
                  onClick={() => setRightTab("cart")}
                  className="mx-3 mb-2 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition"
                >
                  <span>
                    {cart.items.length} item(s) · ₹{cart.total}
                  </span>
                  <span>View Cart →</span>
                </button>
              )}

              {/* Chat Input Bar */}
              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-1.5 border-t border-slate-200/70 bg-white p-3"
              >
                <button
                  type="button"
                  onClick={startVoiceInput}
                  title="Voice Ordering"
                  className={`rounded-full p-2 border transition ${
                    listening
                      ? "bg-rose-50 border-rose-300 text-rose-600 animate-pulse"
                      : "border-slate-200 bg-[#F8FAFC] text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceOut((v) => !v)}
                  title="Toggle spoken replies"
                  className={`rounded-full p-2 border transition ${
                    voiceOut
                      ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                      : "border-slate-200 bg-[#F8FAFC] text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  {voiceOut ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  value={input}
                  onChange={handleInputChange}
                  placeholder="Ask Genie to order..."
                  className="flex-1 min-w-0 rounded-full border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  className="rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-40 p-2 text-white transition"
                >
                  <Send className="h-3.5 w-3.5 text-emerald-400" />
                </button>
              </form>
            </div>
          )}

          {/* RIGHT TAB 2: BENTO CART */}
          {rightTab === "cart" && (
            <div className="flex flex-1 flex-col justify-between overflow-y-auto p-4 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    Your Bento Cart
                  </h2>
                  {cart && cart.items.length > 0 && (
                    <button
                      onClick={async () => {
                        await fetch("/api/cart", {
                          method: "DELETE",
                          headers: authHeaders(),
                        });
                        refreshSidePanels();
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Clear
                    </button>
                  )}
                </div>

                {cartNotice && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                    {cartNotice}
                  </div>
                )}

                {!cart || cart.items.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-pink-200/80 bg-[#FAFBFD] p-8 text-center space-y-2">
                    <ShoppingBag className="h-8 w-8 text-pink-300" />
                    <p className="text-sm font-bold text-slate-700">Bento is empty</p>
                    <p className="text-xs text-slate-400">
                      Pick a dish from the kitchens on the left or ask Genie!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold">
                      <span className="truncate text-slate-900">{cart.restaurant?.name}</span>
                      <span className="inline-flex items-center gap-1 text-emerald-600 shrink-0">
                        <Clock className="h-3.5 w-3.5" /> {cart.etaMinutes}m
                      </span>
                    </div>

                    <div className="space-y-2">
                      {cart.items.map((item) => (
                        <div
                          key={item.dishId}
                          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs"
                        >
                          <div className="pr-2">
                            <div className="font-semibold text-slate-900">{item.name}</div>
                            <div className="text-slate-400">₹{item.price}</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => updateQty(item.dishId, item.quantity - 1)}
                              className="h-6 w-6 rounded-full border border-slate-200 bg-slate-50 font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              -
                            </button>
                            <span className="w-4 text-center font-semibold text-slate-900">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => updateQty(item.dishId, item.quantity + 1)}
                              className="h-6 w-6 rounded-full border border-slate-200 bg-slate-50 font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              +
                            </button>
                            <span className="ml-1 font-bold text-emerald-600">
                              ₹{item.lineTotal}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-500">
                        <span>Subtotal</span>
                        <span>₹{cart.subtotal}</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>Delivery</span>
                        <span>{cart.deliveryFee === 0 ? "FREE" : `₹${cart.deliveryFee}`}</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                        <span>Total</span>
                        <span className="text-emerald-600">₹{cart.total}</span>
                      </div>
                    </div>

                    <button
                      onClick={placeDirectOrder}
                      className="w-full rounded-full bg-slate-900 hover:bg-slate-800 py-2.5 text-xs font-semibold text-white shadow-xs transition"
                    >
                      Confirm & Place Order
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
