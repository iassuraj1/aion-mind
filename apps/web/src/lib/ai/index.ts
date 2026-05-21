/**
 * AI Provider Abstraction Layer — public interface
 *
 * ALL callers (API routes, server actions) import from here.
 * Direct imports of @ai-sdk/* or provider SDKs outside of lib/ai/providers/
 * are blocked by the ESLint no-restricted-imports rule.
 */

import { getServerEnv } from '@/lib/env'
import { inferProvider } from './pricing'
import { generateWithAnthropic, streamWithAnthropic } from './providers/anthropic'
import { generateWithGoogle, streamWithGoogle } from './providers/google'
import { generateWithGroq, streamWithGroq } from './providers/groq'
import { generateWithOpenAI, streamWithOpenAI } from './providers/openai'
import {
  AIProviderError,
  isRetryableError,
  type GenerationRequest,
  type GenerationResult,
  type StreamChunk,
} from './types'

export type { CoreMessage, GenerationRequest, GenerationResult, StreamChunk } from './types'
export { AIProviderError } from './types'
export { inferProvider, calculateCostMicros, PRICING } from './pricing'

// ---------------------------------------------------------------------------
// Helicone key — read once at module load (server-side only)
// ---------------------------------------------------------------------------
function getHeliconeKey(): string | undefined {
  try {
    return getServerEnv().HELICONE_API_KEY
  } catch {
    return undefined
  }
}

// ---------------------------------------------------------------------------
// Structured logging helper
// ---------------------------------------------------------------------------
function logCompletion(req: GenerationRequest, result: GenerationResult, latencyMs: number): void {
  // Using console.info so it's captured by log aggregators without being an error
  console.info(
    JSON.stringify({
      event: 'ai.completion',
      provider: result.provider,
      model: result.model,
      userId: req.userId,
      conversationId: req.conversationId,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      costUsdMicros: result.costUsdMicros,
      finishReason: result.finishReason,
      latencyMs,
    })
  )
}

// ---------------------------------------------------------------------------
// generate() — blocking, returns full result
// ---------------------------------------------------------------------------
export async function generate(req: GenerationRequest): Promise<GenerationResult> {
  const provider = inferProvider(req.model)
  const heliconeKey = getHeliconeKey()
  const start = Date.now()

  let result: GenerationResult

  try {
    switch (provider) {
      case 'anthropic':
        result = await generateWithAnthropic(req, heliconeKey)
        break
      case 'openai':
        result = await generateWithOpenAI(req, heliconeKey)
        break
      case 'google':
        result = await generateWithGoogle(req)
        break
      case 'groq':
        result = await generateWithGroq(req)
        break
      default: {
        const _exhaustive: never = provider
        throw new Error(`Unhandled provider: ${String(_exhaustive)}`)
      }
    }
  } catch (err) {
    // Re-throw AIProviderErrors as-is; wrap any unexpected raw errors
    if (err instanceof AIProviderError) throw err
    throw new AIProviderError(provider, req.model, err, isRetryableError(err))
  }

  const latencyMs = Date.now() - start
  const resultWithLatency = { ...result, latencyMs }
  logCompletion(req, resultWithLatency, latencyMs)
  return resultWithLatency
}

// ---------------------------------------------------------------------------
// stream() — yields StreamChunks, emits 'finish' as final chunk
// ---------------------------------------------------------------------------
export async function* stream(req: GenerationRequest): AsyncGenerator<StreamChunk> {
  const provider = inferProvider(req.model)
  const heliconeKey = getHeliconeKey()
  const start = Date.now()

  let generator: AsyncGenerator<StreamChunk>

  switch (provider) {
    case 'anthropic':
      generator = streamWithAnthropic(req, heliconeKey)
      break
    case 'openai':
      generator = streamWithOpenAI(req, heliconeKey)
      break
    case 'google':
      generator = streamWithGoogle(req)
      break
    case 'groq':
      generator = streamWithGroq(req)
      break
    default: {
      const _exhaustive: never = provider
      throw new Error(`Unhandled provider: ${String(_exhaustive)}`)
    }
  }

  for await (const chunk of generator) {
    if (chunk.type === 'finish') {
      const latencyMs = Date.now() - start
      const resultWithLatency = { ...chunk.result, latencyMs }
      yield { ...chunk, result: resultWithLatency }
      logCompletion(req, resultWithLatency, latencyMs)
      continue
    }

    yield chunk
  }
}
