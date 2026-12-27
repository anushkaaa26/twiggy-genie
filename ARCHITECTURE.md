# Twiggy Genie — Architecture

## 1. High-Level System Design

Genie is a **real MCP client** of the same stateless Streamable HTTP `/mcp` server used by external assistants (Claude Desktop, Cursor, MCP Inspector). There is only **one** code path to search, add to cart, preview, and place an order.

```mermaid
flowchart LR
    UI["Genie Web App (Next.js)"] -->|"/api/chat (AI SDK)"| AGENT["Genie Agent"]
    EXT["Claude / Cursor / MCP Inspector"] -->|"Streamable HTTP + Bearer (/mcp)"| MCP["Twiggy MCP Server"]
    AGENT -->|"Streamable HTTP + Bearer (/mcp)"| MCP
    MCP -->|"Deterministic Guardrails"| SVC["Commerce Service"]
    SVC --> DB[("Neon Postgres")]
```

## 2. Two-Layer Order Confirmation & Anti-Injection Flow

Why does `confirmation_id` live in code?
1. **MCP Layer (`preview_order` → `place_order`)**: `preview_order` hashes `(user_id, restaurant_id, sorted_cart_items, total)` and stores a single-use `conf_...` token with a 5-minute TTL. Any cart modification invalidates the hash, and `place_order` atomically consumes `used_at` in Postgres.
2. **Genie Layer (`APPROVAL_GATE_BLOCKED`)**: A `confirmation_id` only proves a preview happened—not that the user said "yes". Genie's server-side `place_order` tool wrapper checks `isExplicitApprovalMessage(lastUserMessage)` in code and refuses execution if the user did not explicitly approve in their latest turn.

```mermaid
sequenceDiagram
    participant U as User
    participant G as Genie (/api/chat)
    participant M as MCP (/mcp)
    participant DB as Postgres

    U->>G: "Order spicy veg under 300"
    G->>M: search_restaurants + get_menu + add_to_cart
    M->>DB: Enforce diet, allergens, is_open
    G->>M: preview_order
    M->>DB: Insert conf_xxx (cart_hash, TTL 5m)
    G-->>U: Shows summary + asks for "yes"
    Note over G,M: Even if injected, place_order is blocked in code until user approves
    U->>G: "Yes, confirm"
    G->>M: place_order(conf_xxx)
    M->>DB: Verify hash, unused, TTL, >₹2000 gate -> Create ORD-xxx
```

## 3. Stateless Timestamp-Driven Order Simulator

Instead of background workers (which drift or die on serverless platforms), `computeOrderStatus(placedAt, cancelledAt, now)` calculates `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` deterministically from elapsed seconds since `placed_at`. `/api/orders/[id]/stream` pushes live transitions to the UI via Server-Sent Events (SSE).
