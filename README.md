# Aion Mind

> One mind. Every model.

Aion Mind is a premium AI super-app that routes your queries to the best available model automatically — while remembering you across sessions.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      User Browser                        │
│              Next.js 15 (Vercel) — apps/web              │
└────────────────────────┬────────────────────────────────┘
                         │ API calls + SSE streaming
┌────────────────────────▼────────────────────────────────┐
│           Next.js Route Handlers (/api/*)                 │
│      Auth (Clerk) · Rate Limit (Upstash) · Billing       │
└────────────────────────┬────────────────────────────────┘
                         │ HTTP
┌────────────────────────▼────────────────────────────────┐
│        Python FastAPI Orchestrator (Railway)              │
│   Intent Classifier · Prompt Enhancer · Memory Engine    │
└──────┬──────────┬────────────┬───────────┬──────────────┘
       │          │            │           │
  Anthropic    OpenAI       Google       Groq
  (Claude)    (GPT-4o)    (Gemini)    (Llama 3)
```

**Data stores:**
- **PostgreSQL** (Supabase) — users, conversations, messages, billing ledger
- **pgvector** — user memory embeddings
- **Upstash Redis** — rate limits, idempotency keys, hot cache
- **Cloudflare R2** — file uploads, generated outputs

---

## Monorepo Structure

```
aion-mind/
├── apps/
│   ├── web/           # Next.js 15 frontend + API routes
│   └── orchestrator/  # Python FastAPI AI routing service
├── packages/
│   ├── shared/        # Shared TypeScript types + Zod schemas
│   ├── ui/            # Shared shadcn/ui components
│   ├── eslint-config/ # Shared ESLint configuration
│   └── tsconfig/      # Shared TypeScript configs
└── ...config files
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm 9+
- Python 3.12+ (for orchestrator)

### Install

```bash
pnpm install
```

### Development

```bash
pnpm dev          # starts web + orchestrator concurrently
```

### Other commands

```bash
pnpm build        # production build
pnpm typecheck    # TypeScript check across all packages
pnpm lint         # ESLint across all packages
pnpm test         # run all tests
pnpm format       # Prettier format
```

---

## Environment Variables

Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in your keys.

**Never commit `.env` files or API keys to git.**

---

## Phases

| Phase | Status | Description |
|-------|--------|-------------|
| 0 | 🔨 In Progress | Foundation: monorepo, DB schema, provider abstraction |
| 1 | ⬜ Pending | Single-provider MVP: chat UI + streaming + billing |
| 2 | ⬜ Pending | Multi-provider + modes + file uploads |
| 3 | ⬜ Pending | Intent router + prompt enhancer |
| 4 | ⬜ Pending | Memory engine |
| 5+ | ⬜ Pending | Specialized workspaces |
