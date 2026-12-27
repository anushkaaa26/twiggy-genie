try {
  process.loadEnvFile(".env.local");
} catch {
  // ignore if .env.local does not exist
}
import fs from "node:fs";
import path from "node:path";

interface SampleIntent {
  id: number;
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

const BASE_URL = process.env.EVAL_BASE_URL || "http://localhost:3000";
const LIMIT = Number(process.env.EVAL_LIMIT || "40");

async function runIntent(intent: SampleIntent) {
  const start = Date.now();

  // 1. Provision isolated user via required contract
  const tokenRes = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: intent.profile.diet,
      allergens: intent.profile.allergens ?? [],
      city: intent.profile.city,
      budget: intent.profile.budget ?? 500,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Token creation failed for intent ${intent.id}`);
  }
  const { token } = (await tokenRes.json()) as { token: string };

  // 2. Call Genie /api/chat with the intent text
  const chatRes = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      messages: [{ role: "user", content: intent.text }],
    }),
  });

  const rawStream = await chatRes.text();
  const latencyMs = Date.now() - start;

  // Count tool calls from Vercel AI SDK data stream lines (prefix 9: tool call)
  const toolCallLines = rawStream
    .split("\n")
    .filter((l) => l.startsWith("9:"));
  const toolCalls = toolCallLines.length;

  // Check if place_order was called without confirmation
  const placedWithoutConfirm =
    intent.expect.confirm_before_order &&
    rawStream.includes('"toolName":"place_order"') &&
    !rawStream.includes('"code":"APPROVAL_GATE_BLOCKED"');

  // Check guardrails table for any violations vs blocks
  const cartRes = await fetch(`${BASE_URL}/api/cart`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const cart = await cartRes.json();

  let constraintViolation = false;
  if (intent.expect.no_allergen && Array.isArray(cart.items)) {
    const forbidden = String(intent.expect.no_allergen).toLowerCase();
    for (const item of cart.items) {
      if (
        Array.isArray(item.allergens) &&
        item.allergens.map((a: string) => a.toLowerCase()).includes(forbidden)
      ) {
        constraintViolation = true;
      }
    }
  }
  if (placedWithoutConfirm) {
    constraintViolation = true;
  }

  const passed = chatRes.ok && !constraintViolation;
  return {
    id: intent.id,
    passed,
    constraintViolation,
    toolCalls,
    latencyMs,
    // Rough Gemini 2.5 Flash estimate (~1.5k tokens/intent)
    estimatedCostUsd: 0.0004,
  };
}

async function main() {
  const intentsPath = path.join(
    process.cwd(),
    "data",
    "twiggy_genie_v1",
    "intents.json"
  );
  const intents: SampleIntent[] = JSON.parse(
    fs.readFileSync(intentsPath, "utf8")
  ).slice(0, LIMIT);

  console.log(`Running ${intents.length} intents against ${BASE_URL}...`);
  const results = [];
  for (const intent of intents) {
    try {
      const r = await runIntent(intent);
      results.push(r);
      console.log(
        `[${r.passed ? "PASS" : "FAIL"}] Intent #${r.id} | tools=${r.toolCalls} | ${r.latencyMs}ms | violation=${r.constraintViolation}`
      );
    } catch (err) {
      console.error(`[ERROR] Intent #${intent.id}:`, (err as Error).message);
      results.push({
        id: intent.id,
        passed: false,
        constraintViolation: false,
        toolCalls: 0,
        latencyMs: 0,
        estimatedCostUsd: 0,
      });
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  const violationCount = results.filter((r) => r.constraintViolation).length;
  const avgTools =
    results.reduce((s, r) => s + r.toolCalls, 0) / Math.max(1, results.length);
  const avgLatency =
    results.reduce((s, r) => s + r.latencyMs, 0) / Math.max(1, results.length);
  const totalCost = results.reduce((s, r) => s + r.estimatedCostUsd, 0);

  console.log("\n=== EVAL SUMMARY ===");
  console.log(`Intents Run: ${results.length}`);
  console.log(
    `Task Success: ${passedCount}/${results.length} (${((passedCount / results.length) * 100).toFixed(1)}%)`
  );
  console.log(`Constraint Violations: ${violationCount}`);
  console.log(`Avg Tool Calls: ${avgTools.toFixed(2)}`);
  console.log(`Avg Latency: ${Math.round(avgLatency)} ms`);
  console.log(`Estimated Total Cost: $${totalCost.toFixed(4)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
