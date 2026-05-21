# Aion Mind Remaining Work Flow

This document tracks the remaining work to turn Aion Mind into the full
decision layer product:

> Aion Mind routes each task to the best model or model team, uses memory and
> context, evaluates outputs when useful, and learns from cost, latency,
> quality, and user feedback.

## Target Runtime Flow

```mermaid
flowchart TD
  A[User sends message] --> B[Normalize request]
  B --> C[Classify intent]
  C --> D[Retrieve memory and conversation context]
  D --> E[Choose candidate models]
  E --> F{Router confidence}
  F -->|High| G[Call best single model]
  F -->|Low| H[Run top 2 or 3 models in parallel]
  F -->|Premium consensus| I[Run consensus model team]
  G --> J[Stream answer]
  H --> K[Judge/evaluate outputs]
  I --> K
  K --> L[Return best or synthesized answer]
  J --> M[Persist result and metrics]
  L --> M
  M --> N[Collect user feedback]
  N --> O[Improve routing policy over time]
```

## Current Status

| Area                            | Status    | Notes                                                                                                                              |
| ------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Web and desktop shell           | Done      | Electron loads the shared Next.js app.                                                                                             |
| Shared Supabase database        | Done      | One database for web and desktop, with `client_app` metadata.                                                                      |
| Provider abstraction            | Done      | `apps/web/src/lib/ai` routes calls to Google, OpenAI, Anthropic, and Groq providers.                                               |
| Basic intent routing            | Done      | Rule-based routing exists in web fallback and FastAPI orchestrator.                                                                |
| Orchestrator route decision API | Done      | `/v1/routing/decision` returns model decisions.                                                                                    |
| Streaming chat                  | Done      | `/api/chat` streams provider responses.                                                                                            |
| Model decision note             | Done      | Auto mode explains why a model was selected.                                                                                       |
| Supabase chat persistence       | Done      | Conversations, messages, feedback, and model decisions persist server-side.                                                        |
| Local cache safety              | Done      | `aion-chat` localStorage no longer crashes when quota is exceeded.                                                                 |
| Explicit consensus mode         | Done      | User-selected top-2 consensus and judge exist.                                                                                     |
| Automatic low-confidence top-2  | Done      | Auto mode now runs top-2 consensus when router confidence is low.                                                                  |
| Model run logging               | Done      | `model_runs` stores candidate/judge results, errors, tokens, cost, and latency.                                                    |
| Memory engine V1                | Done      | Durable facts/preferences/projects are extracted, deduped, stored, and retrieved with keyword scoring.                             |
| Prompt enhancer                 | Done      | Vague file/context prompts get internal task guidance before model calls.                                                          |
| Feedback loop                   | Done      | Feedback updates routing scores so task-specific model priority can change over time.                                              |
| Cost/latency analytics          | Done      | Cost plus routing, memory, model, judge, and total latency are persisted.                                                          |
| Premium gating                  | Done      | Free stays mostly single-model, Pro can spend credits on automatic top-2, Studio unlocks manual consensus and highest-cost models. |
| Image/document workflows        | Remaining | Need specialized routes, storage, and UI surfaces.                                                                                 |

## Remaining Build Sequence

### 1. Router Confidence

Done: every automatic model decision now includes router confidence.

Schema/code changes:

- `confidence` exists on `ModelDecision` in TypeScript and Python.
- `model_decisions.confidence` is added by migration `006_model_decision_confidence.sql`.
- Broad/ambiguous prompts return low confidence.

Expected behavior:

- High confidence: one best model.
- Low confidence: automatic top-2 race.
- Manual model selection: confidence is not needed for routing.

### 2. Automatic Top-2 Race

Done for the current top-2 path: consensus runs automatically when the router is unsure.

Flow:

- Router returns `confidence < threshold`.
- `/api/chat` calls top-2 candidates in parallel.
- Judge picks or synthesizes the best answer.
- Persist all candidate metadata.

Keep this separate from premium consensus:

- Top-2 race is occasional and automatic.
- Premium consensus is user-selected and can run more models.

### 3. Candidate Output Logging

Done: model calls now persist enough information to learn which model won.

Table:

- `model_runs`

Fields:

- `id`
- `user_id`
- `conversation_id`
- `model_decision_id`
- `provider`
- `model`
- `role`: `candidate` or `judge`
- `status`: `success` or `error`
- `output_text`
- `input_tokens`
- `output_tokens`
- `cost_usd_micros`
- `latency_ms`
- `error_message`
- `created_at`

### 4. Latency Tracking

Done: latency is tracked for:

- routing decision
- memory retrieval
- each model call
- judge call
- full request time

Summary metrics are persisted into `model_decisions`; detailed per-call latency
is persisted into `model_runs`.

### 5. Memory Engine V1

Done for V1: Aion now extracts durable user memories and retrieves relevant
memories before answering.

Flow:

- After successful conversation turns, extract durable facts/preferences.
- Store memories in Supabase `memories`.
- Deduplicate with `memory_key`.
- Retrieve relevant memories with keyword scoring.
- Inject only relevant memories into the prompt.

Later:

- Generate embeddings.
- Retrieve top matching memories with pgvector.
- Add memory review/delete UI.

### 6. Prompt Enhancer

Done: Aion adds internal-only guidance before calling the selected model.

Current V1 behavior:

- Detects vague file prompts such as "read this file".
- Treats attached text/file/image parts as the referenced content.
- Tells the model how to proceed when file contents are available.
- Tells the model not to pretend if no attachment is present.
- Resolves short contextual prompts like "do it" from recent conversation context.

The user-facing message and persisted chat content stay unchanged.

### 7. Feedback Learning Loop

Done for V1: saved feedback now improves routing.

Current behavior:

- Feedback links to the persisted assistant message and model decision.
- `routing_model_feedback` aggregates upvotes/downvotes per user, task type, and model.
- Auto routing reorders task-specific preferred models using those scores.
- Example: if Gemini gets downvoted for coding, its coding priority drops when another configured coding model is available.

Later:

- Add a dashboard query for model win rate by `task_type`.
- Blend quality score with cost and latency.
- Train or tune a routing policy from historical decisions.

### 8. Premium And Credit Gating

Done: expensive flows are protected server-side.

Rules:

- Free: smart router, mostly single model.
- Pro: occasional automatic top-2, higher limits.
- Studio: explicit multi-model consensus and high-cost models.

Uses existing `credit_ledger` functions:

- Reserve credits before model calls.
- Finalize with actual cost after completion.
- Refund on failure/abort.

### 9. Specialized Workflows

Add task-specific routes and UI for:

- Image generation/editing.
- Document analysis.
- Code review/debug workspace.
- Research mode with citations.
- File upload storage through R2/Supabase metadata.

Keep the core chat path stable before expanding these.

## Immediate Next Sprint

1. Add vector embeddings and pgvector retrieval for memories.
2. Add billing UI for credit balance, top-ups, and upgrade prompts.
3. Add specialized document/image/research workflow screens.
4. Add routing analytics dashboard for task/model quality, cost, and latency.

## Definition Of Done For The Brain

Aion Mind is ready for beta when:

- Auto mode reliably chooses different models for different task types.
- Low-confidence prompts automatically trigger top-2 evaluation.
- Consensus mode returns a judged/synthesized answer.
- Every answer logs chosen model, candidates, cost, latency, and feedback.
- Memory retrieval improves answers without leaking irrelevant context.
- Web and desktop show the same synced conversation history.
- Service role keys stay server-side only.
