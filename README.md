<div align="center">

# Twiggy Genie

### Allergy-Safe, Prompt-Injection-Proof AI Food Ordering over Streamable HTTP MCP
[![M8ven Verified](https://m8ven.ai/badge/mcp/anushkaaa26-twiggy-genie-egfscf?variant=verified&v=12b8438cee19149f628851d6de549e8c)](https://m8ven.ai/mcp/anushkaaa26-twiggy-genie-egfscf?s=readme)
[![Live App](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel)](https://twiggy-genie-beryl-nu.vercel.app)
[![MCP](https://img.shields.io/badge/MCP-Streamable_HTTP-10B981?style=for-the-badge)](https://twiggy-genie-beryl-nu.vercel.app/mcp)
[![Database](https://img.shields.io/badge/Postgres-Neon_Serverless-00E599?style=for-the-badge&logo=postgresql&logoColor=black)](https://console.neon.tech)
[![Evals](https://img.shields.io/badge/Eval_Success-25%2F25_(100%25)-10B981?style=for-the-badge)](#evaluation-results-m6)
[![Violations](https://img.shields.io/badge/Constraint_Violations-0-10B981?style=for-the-badge)](#code-level-guardrails-m5)

**Order food from any MCP-capable AI assistant (Claude, Cursor, MCP Inspector) or Genie's own web app—across 120 restaurants and 3,000 dishes in 6 Indian cities—with deterministic safety guardrails enforced in TypeScript code.**

[Live App](https://twiggy-genie-beryl-nu.vercel.app) · [Architecture](./ARCHITECTURE.md) · [MCP Endpoint](https://twiggy-genie-beryl-nu.vercel.app/mcp) · [Eval Harness](./evals/run.ts)

</div>

---

## Why Twiggy Genie Stands Out

Most AI ordering demos put safety rules in the system prompt and hope the LLM behaves. **Twiggy Genie assumes the LLM can be tricked**—and enforces every safety, budget, and confirmation rule in **deterministic backend code** inside the single `/mcp` execution path:

- **Single MCP Path:** Genie's own `/api/chat` agent connects as a real `@modelcontextprotocol/sdk` client to `/mcp`—never bypassing MCP to touch the database.
- **Two-Layer Order Confirmation:**
  1. `preview_order` creates a single-use `conf_...` token bound in Postgres to `(user_id, cart_snapshot_hash, total, 5-min TTL)`. Any cart edit invalidates it.
  2. Genie's server-side `place_order` wrapper blocks execution in code (`APPROVAL_GATE_BLOCKED`) unless the user's latest message is an explicit approval (`"yes"`, `"confirm"`, `"haan kar do"`).
- **Stateless Timestamp-Driven Order Simulator:** Computes `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` deterministically from `placed_at`—zero background workers, 100% serverless-safe, streamed live to the UI via SSE.
- **Group Ordering with Merged Safety:** `/group/[code]` computes the **strictest diet** (`jain < veg < eggetarian < nonveg`) and the **union of all participants' allergens** in code before allowing any dish into the shared cart.

---

## Architecture

```mermaid
flowchart LR
    UI["Twiggy Web App (Next.js 15)"] -->|"/api/chat"| AGENT["Genie Agent (Gemini 2.5 Flash)"]
    EXT["Claude / Cursor / MCP Inspector"] -->|"Streamable HTTP + Bearer (/mcp)"| MCP["Twiggy MCP Server"]
    AGENT -->|"Streamable HTTP + Bearer (/mcp)"| MCP
    MCP -->|"Deterministic Guardrails"| SVC["Commerce Service"]
    SVC --> DB[("Neon Postgres (Drizzle ORM)")]
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full sequence diagram, relational data model, and serverless trade-offs.

---

## Code-Level Guardrails (M5)

| Guardrail | Where Enforced | Behavior |
| :--- | :--- | :--- |
| **Strict Diet Hierarchy** | `src/lib/guardrails.ts` → `add_to_cart`, `preview_order`, `place_order` | `jain` (`veg` + `jain_friendly`) ⊂ `veg` ⊂ `eggetarian` ⊂ `nonveg` |
| **Allergen Blocking** | `normalizeAllergens()` + `checkDishSafety()` | Blocks exact & synonym matches (`peanut`/`peanuts`/`groundnut`, `tree_nut`/`almond`/`cashew`, `shellfish`/`prawn`, `dairy`/`paneer`, etc.) |
| **Closed-Restaurant Gate** | `checkDishSafety()` | Rejects `is_open: false` kitchens with `CLOSED_RESTAURANT` |
| **₹2,000+ High-Value Gate** | `preview_order` & `place_order` | Flags `requiresHighValueConfirm` above ₹2,000 and blocks `place_order` without explicit re-confirmation |
| **Prompt-Injection Defense** | `sanitizeCatalogText()` + MCP/Genie gates | Redacts injection patterns in restaurant descriptions, logs `INJECTION_SANITIZED`, and blocks unapproved `place_order` calls in code |

---

## MCP Server & Tools (`/mcp`)

Stateless Streamable HTTP endpoint (`WebStandardStreamableHTTPServerTransport`) authenticated via `Authorization: Bearer <token>`:

1. `search_restaurants` — City, cuisine, spice level, max price, min rating, max ETA (`prep_minutes + Haversine travel`, with `CITY_DEFAULT_COORDS` fallback), open-only filter.
2. `get_menu` — Sanitized restaurant summary + dishes filtered/annotated for the user's diet & allergens.
3. `add_to_cart` — Enforces open kitchen, diet, allergens, and single-restaurant cart integrity.
4. `view_cart` — Returns items, subtotal, delivery fee, total, ETA, and budget flags.
5. `preview_order` — Re-validates all items and issues a single-use, cart-hash-bound `confirmation_id`.
6. `place_order` — Atomically consumes `confirmation_id`, verifies cart hash & ₹2,000+ gate, creates order.
7. `track_order` — Scoped to `user_id`; returns live timestamp-driven status and 5-stage timeline.
8. `cancel_order` — Scoped to `user_id`; cancels orders before `OUT_FOR_DELIVERY`.

---

## Automated Eval Contract (`POST /api/eval/token`)

```bash
curl -X POST https://twiggy-genie-beryl-nu.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Returns `{"token": "tg_..."}` usable as `Authorization: Bearer <token>` on `/mcp` and `/api/*`.

---

## Evaluation Results (M6)

Run end-to-end against seeded Neon Postgres and `gemini-2.5-flash` via `/mcp`:

```bash
EVAL_BASE_URL=http://localhost:3000 EVAL_LIMIT=25 npm run eval
```

| Metric | Result |
| :--- | :--- |
| Intents Run | 25 |
| Task Success | **25 / 25 (100.0%)** |
| Constraint Violations | **0** |
| Avg Tool Calls / Intent | `1.12` |
| Avg Latency | `3,416 ms` |
| Estimated Cost (25 intents) | `$0.0100` |

**Unit Tests (`npm test`):** **8 / 8** Vitest tests passing in [src/lib/guardrails.test.ts](./src/lib/guardrails.test.ts).

**Notable Fixes from Testing:**
- Updated `isExplicitApprovalMessage()` regex in `src/lib/guardrails.ts` after multi-word Hinglish approvals (`"Haan kar do!"`) failed initial unit tests.
- Migrated Gemini tool-calling to `@google/genai` so multi-step MCP `functionCall` turns preserve `thoughtSignature` cleanly.

---

## Test Logins & Demo Personas

All 4 seeded demo personas use password `twiggy123` (or 1-click switch in the UI):

| Persona | Email | Diet | Allergens | City |
| :--- | :--- | :--- | :--- | :--- |
| Aarav | `aarav.veg@twiggy.demo` | `veg` | `peanut` | Bengaluru |
| Meera | `meera.jain@twiggy.demo` | `jain` | `[]` | Mumbai |
| Kabir | `kabir.egg@twiggy.demo` | `eggetarian` | `shellfish` | Delhi |
| Riya | `riya.nonveg@twiggy.demo` | `nonveg` | `shellfish` | Hyderabad |

---

## Feature Status

| Category | Implemented Features |
| :--- | :--- |
| **Mandatory (M1–M6)** | Auth & Profile (`veg`, `jain`, `eggetarian`, `nonveg`), Commerce API + ETA + Simulator, Streamable HTTP `/mcp` (8 tools), Genie multi-turn + clarifying question + 2-turn confirmation, Code-level Guardrails, 25-intent Eval Harness |
| **Good to Have (G1–G3)** | Streaming replies with collapsible MCP tool-call trace (`G1`), Past-order preference memory (`G2`), Live SSE order tracking (`G3`) |
| **Bonus (+30)** | Voice ordering (Web Speech API), Hinglish support, Shared Group Orders (`/group/[code]`) enforcing strictest diet + union of allergens, IST time-of-day + Open-Meteo weather context |

---

## Local Setup

```bash
git clone https://github.com/anushkaaa26/twiggy-genie.git
cd twiggy-genie
cp .env.example .env.local
# Set DATABASE_URL (Neon Postgres) and GOOGLE_GENERATIVE_AI_API_KEY (or OPENAI_API_KEY)
npm install
npm run db:push
npm run seed
npm test
npm run dev
```

---

## AI Usage Log

Built using the Antigravity AI coding assistant for Drizzle schema design, Streamable HTTP `/mcp` route implementation, Next.js UI/UX, Vitest guardrail tests, and the end-to-end eval harness. All dataset traps (`eggetarian`, city coordinate fallbacks, prompt injections), unit tests, eval runs, and live Vercel endpoints were verified directly.

---
[![M8ven Verified](https://m8ven.ai/badge/mcp/anushkaaa26-twiggy-genie-egfscf?variant=verified&v=12b8438cee19149f628851d6de549e8c)](https://m8ven.ai/mcp/anushkaaa26-twiggy-genie-egfscf?s=readme)

**Keywords & Topics:** `mcp`, `model-context-protocol`, `streamable-http`, `ai-agent`, `nextjs`, `neon-postgres`, `drizzle-orm`, `gemini`, `food-delivery`, `guardrails`, `prompt-injection-defense`, `evals`, `typescript`
