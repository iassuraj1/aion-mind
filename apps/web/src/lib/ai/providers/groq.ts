import { createGroq } from '@ai-sdk/groq'
import { generateText, streamText } from 'ai'

import { getServerEnv } from '@/lib/env'
import { hasUsableEnvValue } from '@/lib/env-values'
import { calculateCostMicros } from '../pricing'
import {
  AIProviderError,
  isRetryableError,
  type GenerationRequest,
  type GenerationResult,
  type StreamChunk,
} from '../types'

let _client: ReturnType<typeof createGroq> | undefined

function getClient(): ReturnType<typeof createGroq> {
  if (_client) return _client
  const env = getServerEnv()
  if (!hasUsableEnvValue(env.GROQ_API_KEY)) {
    throw new Error('GROQ_API_KEY is not configured.')
  }
  _client = createGroq({ apiKey: env.GROQ_API_KEY })
  return _client
}

export async function generateWithGroq(req: GenerationRequest): Promise<GenerationResult> {
  const client = getClient()
  try {
    const { text, usage, finishReason } = await generateText({
      model: client(req.model),
      messages: req.messages,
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
      provider: 'groq',
      model: req.model,
      costUsdMicros: calculateCostMicros('groq', req.model, inputTokens, outputTokens),
    }
  } catch (err) {
    throw new AIProviderError('groq', req.model, err, isRetryableError(err))
  }
}

export async function* streamWithGroq(req: GenerationRequest): AsyncGenerator<StreamChunk> {
  const client = getClient()
  try {
    const result = streamText({
      model: client(req.model),
      messages: req.messages,
      ...(req.abortSignal !== undefined && { abortSignal: req.abortSignal }),
      ...(req.system !== undefined && { system: req.system }),
      ...(req.temperature !== undefined && { temperature: req.temperature }),
      ...(req.maxTokens !== undefined && { maxTokens: req.maxTokens }),
    })
    for await (const chunk of result.textStream) {
      yield { type: 'text-delta', textDelta: chunk }
    }
    const usage = await result.usage
    const finishReason = await result.finishReason
    const inputTokens = usage.promptTokens
    const outputTokens = usage.completionTokens
    yield {
      type: 'finish',
      result: {
        text: await result.text,
        usage: { inputTokens, outputTokens },
        finishReason: finishReason ?? 'stop',
        provider: 'groq',
        model: req.model,
        costUsdMicros: calculateCostMicros('groq', req.model, inputTokens, outputTokens),
      },
    }
  } catch (err) {
    throw new AIProviderError('groq', req.model, err, isRetryableError(err))
  }
}
