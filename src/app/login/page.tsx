"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { FoodDoodles } from "@/components/FoodDoodles";

const ALLERGEN_OPTIONS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];

const DEMO_PERSONAS = [
  {
    label: "Aarav · Veg + Peanut Allergy",
    city: "Bengaluru",
    token: "tg_demo_veg_peanut_bengaluru",
  },
  {
    label: "Meera · Strict Jain",
    city: "Mumbai",
    token: "tg_demo_jain_mumbai",
  },
  {
    label: "Kabir · Eggetarian",
    city: "Delhi",
    token: "tg_demo_egg_delhi",
  },
  {
    label: "Riya · Non-Veg + Shellfish Allergy",
    city: "Hyderabad",
    token: "tg_demo_nonveg_hyderabad",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup" | "eval">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<"veg" | "jain" | "eggetarian" | "nonveg">("veg");
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState(500);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const toggleAllergen = (a: string) => {
    setSelectedAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  const saveAndRedirect = (rawToken: string) => {
    localStorage.setItem("tg_token", rawToken);
    document.cookie = `tg_token=${encodeURIComponent(rawToken)}; path=/; max-age=604800; SameSite=Lax`;
    router.push("/");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "eval") {
        const res = await fetch("/api/eval/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            diet,
            allergens: selectedAllergens,
            city,
            budget,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to generate eval token");
        saveAndRedirect(json.token);
        return;
      }

      const url = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? {
              email,
              password,
              name,
              address,
              city,
              diet,
              allergens: selectedAllergens,
              defaultBudget: budget,
            }
          : { email, password };

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Authentication failed");
      saveAndRedirect(json.token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F5F6FA] text-slate-900 flex items-center justify-center p-4 sm:p-8">
      <FoodDoodles />

      <div className="relative z-10 mx-auto grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white shadow-[0_24px_70px_rgba(15,23,42,0.08)] lg:grid-cols-12">
        {/* Left Pastel Showcase Panel */}
        <div className="flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200/70 bg-gradient-to-br from-[#F2F6FF] via-[#F7FBF7] to-[#EEF4FF] p-8 lg:col-span-5">
          <div className="space-y-4">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Twiggy Genie
            </Link>

            <div className="flex items-center gap-3 pt-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-emerald-600 shadow-xs">
                <UtensilsCrossed className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  Twiggy Genie
                </h1>
                <p className="text-xs text-slate-500">
                  AI Food Ordering over Streamable HTTP MCP
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white bg-white/80 p-2 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/hero-feast.jpg"
                alt="Twiggy Genie food illustration"
                className="h-44 w-full rounded-xl object-cover"
              />
            </div>

            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 font-medium">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Code-enforced diet & allergen safety
              </div>
              <div className="flex items-center gap-2 font-medium">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                2-turn order confirmation & ₹2,000+ gate
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              1-Click Demo Personas
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {DEMO_PERSONAS.map((p) => (
                <button
                  key={p.token}
                  type="button"
                  onClick={() => saveAndRedirect(p.token)}
                  className="flex items-center justify-between rounded-full border border-slate-200/80 bg-white/90 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-white hover:shadow-xs transition"
                >
                  <span>{p.label}</span>
                  <span className="text-[10px] text-emerald-600 font-semibold">
                    {p.city} →
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-8 lg:col-span-7 flex flex-col justify-center">
          {/* Tactile Porcelain Pill Switcher */}
          <div className="mb-6 flex rounded-full border border-slate-200/80 bg-[#F1F3F8] p-1.5 shadow-inner">
            {(
              [
                ["login", "Sign In"],
                ["signup", "Create Account"],
                ["eval", "Eval Token"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMode(key);
                  setError(null);
                }}
                className={`flex-1 flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition ${
                  mode === key
                    ? "bg-white text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.08)]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {mode === key && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" />
                )}
                {label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode !== "eval" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Email
                  </label>
                  <input
                    required
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Password
                  </label>
                  <input
                    required
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            {mode === "signup" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Full Name
                  </label>
                  <input
                    required
                    placeholder="Aarav Sharma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Delivery Address
                  </label>
                  <input
                    required
                    placeholder="100ft Road, Indiranagar"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-400 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            {(mode === "signup" || mode === "eval") && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      City
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-sm text-slate-900"
                    >
                      <option>Bengaluru</option>
                      <option>Mumbai</option>
                      <option>Delhi</option>
                      <option>Hyderabad</option>
                      <option>Chennai</option>
                      <option>Pune</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Diet Preference
                    </label>
                    <select
                      value={diet}
                      onChange={(e) =>
                        setDiet(
                          e.target.value as "veg" | "jain" | "eggetarian" | "nonveg"
                        )
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-sm text-slate-900"
                    >
                      <option value="veg">Vegetarian</option>
                      <option value="jain">Strict Jain</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Budget (₹{budget})
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={10000}
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600">
                    Allergens to Block in Code
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ALLERGEN_OPTIONS.map((a) => {
                      const active = selectedAllergens.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleAllergen(a)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : "border border-slate-200 bg-[#F8FAFC] text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {a.replace("_", " ")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-slate-900 hover:bg-slate-800 py-3 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(15,23,42,0.18)] transition disabled:opacity-60"
            >
              {loading
                ? "Please wait..."
                : mode === "eval"
                  ? "Generate Eval Token & Launch Genie"
                  : mode === "signup"
                    ? "Create Account & Start Ordering"
                    : "Sign In to Twiggy Genie"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
