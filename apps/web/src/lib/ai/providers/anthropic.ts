import { createAnthropic } from '@ai-sdk/anthropic'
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

let _client: ReturnType<typeof createAnthropic> | undefined

function getClient(heliconeKey?: string): ReturnType<typeof createAnthropic> {
  if (_client) return _client
  const env = getServerEnv()
  if (!hasUsableEnvValue(env.ANTHROPIC_API_KEY)) {
    throw new Error('ANTHROPIC_API_KEY is not configured.')
  }
  _client = heliconeKey
    ? createAnthropic({
        apiKey: env.ANTHROPIC_API_KEY,
        baseURL: 'https://anthropic.helicone.ai',
        headers: { 'Helicone-Auth': `Bearer ${heliconeKey}` },
      })
    : createAnthropic({ apiKey: env.ANTHROPIC_API_KEY })
  return _client
}

export async function generateWithAnthropic(
  req: GenerationRequest,
  heliconeKey?: string
): Promise<GenerationResult> {
  const client = getClient(heliconeKey)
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
      provider: 'anthropic',
      model: req.model,
      costUsdMicros: calculateCostMicros('anthropic', req.model, inputTokens, outputTokens),
    }
  } catch (err) {
    throw new AIProviderError('anthropic', req.model, err, isRetryableError(err))
  }
}

export async function* streamWithAnthropic(
  req: GenerationRequest,
  heliconeKey?: string
): AsyncGenerator<StreamChunk> {
  const client = getClient(heliconeKey)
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
        provider: 'anthropic',
        model: req.model,
        costUsdMicros: calculateCostMicros('anthropic', req.model, inputTokens, outputTokens),
      },
    }
  } catch (err) {
    throw new AIProviderError('anthropic', req.model, err, isRetryableError(err))
  }
}
