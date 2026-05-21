import type { CoreMessage } from 'ai'

// Re-export so callers never import 'ai' directly
export type { CoreMessage }

// ---------------------------------------------------------------------------
// Provider identity
// ---------------------------------------------------------------------------
export type ProviderId = 'anthropic' | 'openai' | 'google' | 'groq'

// ---------------------------------------------------------------------------
// Request / result shapes
// ---------------------------------------------------------------------------
export interface GenerationRequest {
  messages: CoreMessage[]
  model: string
  system?: string
  temperature?: number
  maxTokens?: number
  /** Clerk user_id — passed to Helicone for per-user cost tracking */
  userId: string
  conversationId: string
  idempotencyKey: string
  abortSignal?: AbortSignal
}

export interface TokenUsage {
  inputTokens: number
  outputTokens: number
}

export interface GenerationResult {
  text: string
  usage: TokenUsage
  finishReason: string
  provider: ProviderId
  model: string
  costUsdMicros: number
  latencyMs?: number
}

// ---------------------------------------------------------------------------
// Streaming
// ---------------------------------------------------------------------------
export type StreamChunk =
  | { type: 'text-delta'; textDelta: string }
  | { type: 'finish'; result: GenerationResult }

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
export class AIProviderError extends Error {
  readonly name = 'AIProviderError'

  constructor(
    public readonly provider: ProviderId,
    public readonly model: string,
    public readonly originalError: unknown,
    /** true = safe to retry with backoff; false = do not retry */
    public readonly retryable: boolean
  ) {
    const cause = originalError instanceof Error ? originalError.message : String(originalError)
    super(`[${provider}/${model}] ${cause}`)
    // Preserve original stack when available
    if (originalError instanceof Error && originalError.stack) {
      this.stack = originalError.stack
    }
  }
}

// ---------------------------------------------------------------------------
// Internal helper — used by providers to classify errors
// ---------------------------------------------------------------------------
export function isRetryableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const msg = error.message.toLowerCase()
  // Rate limits and transient server errors are retryable
  return (
    msg.includes('rate limit') ||
    msg.includes('529') ||
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('timeout') ||
    msg.includes('overloaded')
  )
}
