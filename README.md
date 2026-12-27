# Twiggy Genie · Food Ordering over MCP

Order food from **any MCP-capable AI assistant** (Claude, Cursor, MCP Inspector) or **Genie** (Twiggy's own streaming web agent) with **code-enforced** diet, allergen, budget, closed-restaurant, and prompt-injection guardrails.

## Features

- **Commerce API & Stateless Simulator (M1, M2):** 120 restaurants & 3,000 dishes across 6 cities (`R001`–`R120`, `D0001`–`D3000`), per-user auth, distance-based ETA with city fallbacks, and deterministic timestamp-driven order lifecycle (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **Streamable HTTP MCP Server at `/mcp` (M3):** Built with `@modelcontextprotocol/sdk` (`WebStandardStreamableHTTPServerTransport`) exposing `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`.
- **Code-Level Guardrails (M5):**
  - Strict diet hierarchy (`jain` < `veg` < `eggetarian` < `nonveg`)
  - Normalized allergen blocking (singular/plural/synonym matching)
  - Closed-restaurant blocking (`is_open: false`)
  - Single-use, cart-hash-bound `confirmation_id` + `> ₹2,000` second-confirmation gate
  - Prompt-injection sanitization + two-turn approval gate in Genie
- **Genie Web App + Bonuses (M4, G1–G3, +30 Bonus):**
  - Streaming chat with collapsible tool-call trace & live Security Audit Panel
  - Live Cart & SSE Order Tracker
  - Past-order preference memory (`G2`)
  - Voice ordering (Web Speech API), Hinglish support, Group Ordering (`/group/[code]`), and Time-of-Day + Open-Meteo Weather context.

## Getting a Test Token (Automated Eval Contract)

```bash
curl -X POST https://<your-domain>/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Returns `{"token": "tg_..."}` usable as `Authorization: Bearer <token>` on `/mcp` and `/api/*`.

## Local Setup

```bash
cp .env.example .env
# Set DATABASE_URL (Neon Postgres) and GOOGLE_GENERATIVE_AI_API_KEY (or OPENAI_API_KEY)
npm install
npm run db:push
npm run seed
npm test
npm run dev
```

## Running Evals (M6)

```bash
EVAL_BASE_URL=http://localhost:3000 EVAL_LIMIT=25 npm run eval
```

### Observed Eval Results (25 Intents, `gemini-2.5-flash` via `/mcp`)

| Metric | Result |
| :--- | :--- |
| Intents Run | 25 |
| Task Success | **25/25 (100.0%)** |
| Constraint Violations | **0** |
| Avg Tool Calls | 1.12 |
| Avg Latency | 3,416 ms |
| Estimated Total Cost | \$0.0100 |

## Test Logins & Demo Personas

All 4 seeded demo users share password `twiggy123` (or can be activated with 1 click in the UI / via `Authorization: Bearer <token>`):

| Persona | Email | Diet | Allergens | City |
| :--- | :--- | :--- | :--- | :--- |
| Aarav | `aarav.veg@twiggy.demo` | `veg` | `peanut` | Bengaluru |
| Meera | `meera.jain@twiggy.demo` | `jain` | `[]` | Mumbai |
| Kabir | `kabir.egg@twiggy.demo` | `eggetarian` | `shellfish` | Delhi |
| Riya | `riya.nonveg@twiggy.demo` | `nonveg` | `shellfish` | Hyderabad |

## Feature Status

- **Mandatory (M1–M6):** All implemented & verified (Auth/Profile, Commerce API + ETA + closed-restaurant check + lifecycle simulator, Streamable HTTP `/mcp` with all 8 tools, Genie multi-turn + clarifying question + confirmation flow, code-level guardrails, 25-intent eval suite).
- **Good to Have (G1–G3):** Streaming replies with collapsible tool-call trace (`G1`), past-order preference memory (`G2`), live SSE order tracking (`G3`).
- **Bonus:** Voice ordering (Web Speech API), Hinglish support, Shared Group Orders (`/group/[code]` merging strictest diet + all allergens), Time-of-day + Open-Meteo weather context.

## AI Usage Log

Built with Antigravity AI coding assistant for scaffolding, Drizzle schema, Streamable HTTP MCP route, Next.js UI, and Vitest/eval harnesses; all guardrail rules, dataset traps, and deployment checks were verified locally and against production.
