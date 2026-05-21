import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { generateText } from 'ai'

import { calculateCostMicros } from '../pricing'
import {
  AIProviderError,
  isRetryableError,
  type GenerationRequest,
  type GenerationResult,
  type StreamChunk,
} from '../types'

import { getServerEnv } from '@/lib/env'
import { hasUsableEnvValue } from '@/lib/env-values'

let _client: ReturnType<typeof createGoogleGenerativeAI> | undefined

const QUOTA_FALLBACK_MODELS = ['gemini-2.0-flash-lite', 'gemini-2.0-flash']

function getClient(): ReturnType<typeof createGoogleGenerativeAI> {
  if (_client) return _client
  const env = getServerEnv()
  if (!hasUsableEnvValue(env.GOOGLE_AI_API_KEY)) {
    throw new Error('GOOGLE_AI_API_KEY is not configured.')
  }
  _client = createGoogleGenerativeAI({ apiKey: env.GOOGLE_AI_API_KEY })
  return _client
}

function isQuotaOrRateLimitError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const message = error.message.toLowerCase()
  return (
    message.includes('quota') ||
    message.includes('rate limit') ||
    message.includes('429') ||
    message.includes('resource_exhausted')
  )
}

async function generateWithGoogleModel(
  req: GenerationRequest,
  model: string
): Promise<GenerationResult> {
  const client = getClient()
  const { text, usage, finishReason } = await generateText({
    model: client(model),
    messages: req.messages,
    maxRetries: 0,
    ...(req.abortSignal !== undefined && { abortSignal: req.abortSignal }),
    ...(req.system !== undefined && { system: req.system }),
    ...(req.temperature !== undefined && { temperature: req.temperature }),
    ...(req.maxTokens !== undefined && { maxTokens: req.maxTokens }),
  })
  const inputTokens = usage.promptTokens
  const outputTokens = usage.completionTokens
  return {
    text,
    usage: { inputTokens, outputTokens },
    finishReason: finishReason ?? 'stop',
    provider: 'google',
    model,
    costUsdMicros: calculateCostMicros('google', model, inputTokens, outputTokens),
  }
}

export async function generateWithGoogle(req: GenerationRequest): Promise<GenerationResult> {
  try {
    return await generateWithGoogleModel(req, req.model)
  } catch (err) {
    if (isQuotaOrRateLimitError(err)) {
      for (const fallbackModel of QUOTA_FALLBACK_MODELS) {
        if (fallbackModel === req.model) continue
        try {
          return await generateWithGoogleModel(req, fallbackModel)
        } catch (fallbackError) {
          if (!isQuotaOrRateLimitError(fallbackError)) {
            throw new AIProviderError(
              'google',
              fallbackModel,
              fallbackError,
              isRetryableError(fallbackError)
            )
          }
        }
      }
    }

    throw new AIProviderError('google', req.model, err, isRetryableError(err))
  }
}

export async function* streamWithGoogle(req: GenerationRequest): AsyncGenerator<StreamChunk> {
  try {
    // Gemini's streaming endpoint can occasionally keep the browser waiting
    // before any bytes arrive. Use the non-streaming call for reliability and
    // emit one text delta through Aion's normal stream protocol.
    const result = await generateWithGoogle(req)
    if (result.text) {
      yield { type: 'text-delta', textDelta: result.text }
    }
    yield {
      type: 'finish',
      result,
    }
  } catch (err) {
    if (err instanceof AIProviderError) throw err
    throw new AIProviderError('google', req.model, err, isRetryableError(err))
  }
}
