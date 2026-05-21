# Aion Mind

> One mind. Every model.

Aion Mind is a premium AI super-app that routes your queries to the best available model — Claude, GPT-4, Gemini, Copilot, Llama — while remembering you across sessions.

**Current target: Desktop (Electron). Web deployment follows.**

---

## Architecture

```
┌─────────────────────────────────────────────────┐
│            Electron Desktop App                  │
│  ┌─────────────────────────────────────────┐    │
│  │   Renderer: Next.js 15 (React 19)       │    │
│  │   (same codebase ships to web later)    │    │
│  └──────────────┬──────────────────────────┘    │
│                 │ IPC (contextBridge)            │
│  ┌──────────────▼──────────────────────────┐    │
│  │   Main Process (Node.js)                │    │
│  │   Window · Tray · Menu · Auto-update    │    │
│  └─────────────────────────────────────────┘    │
└──────────────────┬──────────────────────────────┘
                   │ HTTP / SSE streaming
┌──────────────────▼──────────────────────────────┐
│         Next.js Route Handlers (/api/*)           │
│   Auth · Rate Limit · Credit Billing             │
└──────────────────┬──────────────────────────────┘
                   │ HTTP
┌──────────────────▼──────────────────────────────┐
│       Python FastAPI Orchestrator                 │
│  Intent Classifier · Enhancer · Memory Engine    │
└──────┬──────────┬────────────┬──────────────────┘
       │          │            │           │
  Anthropic    OpenAI       Google       Groq
  (Claude)    (GPT-4o)    (Gemini)   (Llama 3)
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
│   ├── desktop/       # Electron main process + packaging config
│   ├── web/           # Next.js 15 renderer (shared with web deployment)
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

### Run Desktop App (development)

```bash
# From apps/desktop — starts Next.js + Electron together
cd apps/desktop
pnpm dev
```

This will:

1. Start the Next.js dev server on port 3000
2. Wait for it to be ready
3. Launch Electron pointing to `http://localhost:3000`

### Run Web Only (browser)

```bash
cd apps/web
pnpm dev
# Open http://localhost:3000
```

### Build Desktop Installer

```bash
cd apps/desktop
pnpm build:win    # Windows NSIS installer
pnpm build:mac    # macOS DMG
pnpm build:linux  # Linux AppImage + deb
```

### Other commands (from repo root)

```bash
pnpm typecheck    # TypeScript check across all packages
pnpm lint         # ESLint across all packages
pnpm test         # run all tests
pnpm format       # Prettier format
```

---

## Environment Variables

Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in your keys.

**Never commit `.env` files or API keys to git.**

Key services needed:
| Service | Purpose | Free tier |
|---------|---------|-----------|
| [Clerk](https://clerk.com) | Auth | ✅ |
| [Supabase](https://supabase.com) | PostgreSQL + pgvector | ✅ |
| [Anthropic](https://console.anthropic.com) | Claude models | Pay-as-you-go |
| [Upstash](https://upstash.com) | Redis rate limiting | ✅ |

---

## Phases

| Phase | Status      | Description                                           |
| ----- | ----------- | ----------------------------------------------------- |
| 0     | ✅ Complete | Foundation: monorepo, DB schema, provider abstraction |
| 1     | 🔨 Next     | Chat UI + streaming + Stripe billing                  |
| 2     | ⬜          | Multi-provider + modes + file uploads                 |
| 3     | ⬜          | Intent router + prompt enhancer                       |
| 4     | ⬜          | Memory engine (pgvector)                              |
| 5+    | ⬜          | Specialized workspaces + web deployment               |
