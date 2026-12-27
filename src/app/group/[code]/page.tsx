"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Users,
} from "lucide-react";
import { FoodDoodles } from "@/components/FoodDoodles";

interface Participant {
  name: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
}

interface GroupData {
  group: {
    code: string;
    participants: Participant[];
  };
  items: Array<{
    id: string;
    participantName: string;
    quantity: number;
    dish: { id: string; name: string; price: number };
  }>;
  mergedConstraints: {
    strictestDiet: string;
    allAllergens: string[];
  };
}

const ALLERGEN_OPTIONS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];

export default function GroupOrderPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [data, setData] = useState<GroupData | null>(null);
  const [name, setName] = useState("");
  const [diet, setDiet] = useState<Participant["diet"]>("veg");
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>([]);
  const [dishId, setDishId] = useState("D0001");
  const [participantName, setParticipantName] = useState("");
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = async () => {
    const res = await fetch(`/api/group-orders/${code}`);
    if (res.ok) {
      const json = await res.json();
      setData(json);
      if (!participantName && json.group?.participants?.[0]?.name) {
        setParticipantName(json.group.participants[0].name);
      }
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const toggleAllergen = (a: string) => {
    setSelectedAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  const joinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch(`/api/group-orders/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "join",
        name,
        diet,
        allergens: selectedAllergens,
      }),
    });
    if (res.ok) {
      setParticipantName(name);
      setName("");
      setSelectedAllergens([]);
      setFeedback({
        ok: true,
        text: "Joined! Group safety constraints updated for everyone.",
      });
      load();
    }
  };

  const addDish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch(`/api/group-orders/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_item",
        participantName: participantName || "Guest",
        dishId: dishId.trim(),
        quantity: 1,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({
        ok: false,
        text: `Blocked (${json.code}): ${json.error}`,
      });
    } else {
      setFeedback({
        ok: true,
        text: `Added ${dishId.trim()} to the shared group cart!`,
      });
      load();
    }
  };

  const copyShareLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const totalAmount =
    data?.items.reduce((s, item) => s + item.dish.price * item.quantity, 0) ?? 0;

  return (
    <div className="relative min-h-screen bg-[#F5F6FA] text-slate-900 p-4 sm:p-8">
      <FoodDoodles />

      <main className="relative z-10 mx-auto max-w-5xl space-y-5">
        {/* Top Porcelain Pill Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Genie
          </Link>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-2xs">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" />
              Group Code: <strong className="font-mono">{code}</strong>
            </span>
            <button
              type="button"
              onClick={copyShareLink}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white shadow-xs transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-emerald-400" /> Share Link
                </>
              )}
            </button>
          </div>
        </div>

        {/* Main Elevated Card */}
        <div className="rounded-[2rem] border border-slate-200/80 bg-white p-6 sm:p-8 shadow-[0_20px_60px_rgba(15,23,42,0.06)] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-100 text-emerald-600 shadow-xs">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  Shared Group Order
                </h1>
                <p className="text-xs text-slate-500">
                  Enforces the strictest diet and the union of everyone&apos;s allergens in code.
                </p>
              </div>
            </div>

            {data && (
              <div className="flex flex-wrap gap-1.5">
                {data.group.participants.map((p, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-slate-700"
                  >
                    <span>{p.name}</span>
                    <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                      {p.diet}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Active Merged Guardrail Banner */}
          {data && (
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-[#F2FBF6] to-teal-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
                <div className="text-xs sm:text-sm text-slate-700">
                  <span>Active Group Guardrail: </span>
                  <strong className="rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 text-emerald-700 uppercase text-xs font-bold">
                    {data.mergedConstraints.strictestDiet}
                  </strong>
                  <span className="mx-2 text-slate-400">·</span>
                  <span>Blocked Allergens: </span>
                  <strong className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-rose-700 text-xs font-semibold">
                    {data.mergedConstraints.allAllergens.length
                      ? data.mergedConstraints.allAllergens.join(", ")
                      : "None"}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
                feedback.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Two Clean Pastel Action Cards */}
          <div className="grid gap-5 md:grid-cols-2">
            <form
              onSubmit={joinGroup}
              className="space-y-3.5 rounded-3xl border border-slate-200/80 bg-[#F8FAFC] p-5"
            >
              <h2 className="text-sm font-bold text-slate-900">
                1. Join with your diet & allergens
              </h2>
              <input
                required
                placeholder="Your name (e.g. Riya)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
              />
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as Participant["diet"])}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-400 focus:outline-none"
              >
                <option value="veg">Vegetarian</option>
                <option value="jain">Strict Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-Veg</option>
              </select>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                  Your Allergens (merged with group)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGEN_OPTIONS.map((a) => {
                    const active = selectedAllergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {a.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button className="w-full rounded-full bg-slate-900 hover:bg-slate-800 py-2.5 text-xs font-semibold text-white shadow-xs transition">
                Join Group
              </button>
            </form>

            <form
              onSubmit={addDish}
              className="flex flex-col justify-between space-y-3.5 rounded-3xl border border-slate-200/80 bg-[#F8FAFC] p-5"
            >
              <div className="space-y-3.5">
                <h2 className="text-sm font-bold text-slate-900">
                  2. Add a dish by ID
                </h2>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                    Ordered By
                  </label>
                  <input
                    required
                    placeholder="Participant name"
                    value={participantName}
                    onChange={(e) => setParticipantName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                    Dish ID (e.g. D0001)
                  </label>
                  <input
                    required
                    placeholder="Dish ID (e.g. D0001)"
                    value={dishId}
                    onChange={(e) => setDishId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>
              <button className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-slate-100 py-2.5 text-xs font-semibold text-slate-900 shadow-xs transition">
                <Plus className="h-3.5 w-3.5 text-emerald-600" /> Add Safe Dish
              </button>
            </form>
          </div>

          {/* Group Cart Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-emerald-600" />
                Group Cart ({data?.items.length ?? 0} items)
              </h2>
              {totalAmount > 0 && (
                <span className="text-sm font-bold text-emerald-700">
                  Total: ₹{totalAmount}
                </span>
              )}
            </div>

            {!data || data.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] p-8 text-center text-xs text-slate-500">
                No dishes added yet. Join with your diet and add a safe dish above!
              </div>
            ) : (
              <div className="space-y-2">
                {data.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-sm"
                  >
                    <div>
                      <strong className="text-slate-900">{item.dish.name}</strong>{" "}
                      <span className="font-mono text-xs text-slate-400">
                        ({item.dish.id})
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        by {item.participantName}
                      </span>
                    </div>
                    <span className="font-bold text-emerald-700">
                      ₹{item.dish.price} × {item.quantity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
