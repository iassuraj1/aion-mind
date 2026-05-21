import type { ProviderId } from './types'

// ---------------------------------------------------------------------------
// Pricing table — USD per 1 million tokens
// Sources (as of 2025):
//   Anthropic: https://www.anthropic.com/pricing
//   OpenAI:    https://openai.com/api/pricing
//   Google:    https://ai.google.dev/pricing
//   Groq:      https://groq.com/pricing
// ---------------------------------------------------------------------------

interface ModelPricing {
  inputPerMillion: number
  outputPerMillion: number
}

export const PRICING: Record<ProviderId, Record<string, ModelPricing>> = {
  anthropic: {
    // Claude 4 family
    'claude-opus-4-7': { inputPerMillion: 15.0, outputPerMillion: 75.0 },
    'claude-opus-4-6': { inputPerMillion: 15.0, outputPerMillion: 75.0 },
    'claude-sonnet-4-6': { inputPerMillion: 3.0, outputPerMillion: 15.0 },
    'claude-haiku-4-5': { inputPerMillion: 0.25, outputPerMillion: 1.25 },
    'claude-haiku-4-5-20251001': { inputPerMillion: 0.25, outputPerMillion: 1.25 },
  },

  openai: {
    // GPT-4o family
    'gpt-4o': { inputPerMillion: 2.5, outputPerMillion: 10.0 },
    'gpt-4o-mini': { inputPerMillion: 0.15, outputPerMillion: 0.6 },
    // o-series (reasoning)
    o1: { inputPerMillion: 15.0, outputPerMillion: 60.0 },
    'o1-mini': { inputPerMillion: 3.0, outputPerMillion: 12.0 },
    'o3-mini': { inputPerMillion: 1.1, outputPerMillion: 4.4 },
    // Embedding (not used for generation but included for completeness)
    'text-embedding-3-small': { inputPerMillion: 0.02, outputPerMillion: 0.0 },
    'text-embedding-3-large': { inputPerMillion: 0.13, outputPerMillion: 0.0 },
  },

  google: {
    // Gemini 2.x
    'gemini-2.5-flash': { inputPerMillion: 0.3, outputPerMillion: 2.5 },
    'gemini-2.0-pro-exp': { inputPerMillion: 1.25, outputPerMillion: 5.0 },
    'gemini-2.0-flash': { inputPerMillion: 0.075, outputPerMillion: 0.3 },
    'gemini-2.0-flash-lite': { inputPerMillion: 0.075, outputPerMillion: 0.3 },
    // Gemini 1.5
    'gemini-1.5-pro': { inputPerMillion: 1.25, outputPerMillion: 5.0 },
    'gemini-1.5-flash': { inputPerMillion: 0.075, outputPerMillion: 0.3 },
  },

  groq: {
    // Llama 3.x on Groq
    'llama-3.3-70b-versatile': { inputPerMillion: 0.59, outputPerMillion: 0.79 },
    'llama-3.1-70b-versatile': { inputPerMillion: 0.59, outputPerMillion: 0.79 },
    'llama-3.1-8b-instant': { inputPerMillion: 0.05, outputPerMillion: 0.08 },
    'llama3-70b-8192': { inputPerMillion: 0.59, outputPerMillion: 0.79 },
    'llama3-8b-8192': { inputPerMillion: 0.05, outputPerMillion: 0.08 },
    // Mixtral
    'mixtral-8x7b-32768': { inputPerMillion: 0.24, outputPerMillion: 0.24 },
  },
}

// ---------------------------------------------------------------------------
// Cost calculation — returns integer micros (1 USD = 1,000,000 micros)
// Using integer micros avoids floating-point drift in the billing ledger.
// ---------------------------------------------------------------------------
export function calculateCostMicros(
  provider: ProviderId,
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const providerPricing = PRICING[provider]
  // Exact model match
  let modelPricing = providerPricing[model]

  // Fallback: strip version suffix and try again (e.g. "claude-sonnet-4-6-20250101" → "claude-sonnet-4-6")
  if (!modelPricing) {
    const baseModel = model.replace(/-\d{8}$/, '')
    modelPricing = providerPricing[baseModel]
  }

  if (!modelPricing) return 0

  const inputCostUsd = (inputTokens / 1_000_000) * modelPricing.inputPerMillion
  const outputCostUsd = (outputTokens / 1_000_000) * modelPricing.outputPerMillion
  return Math.round((inputCostUsd + outputCostUsd) * 1_000_000)
}

// ---------------------------------------------------------------------------
// Model → provider dispatcher
// ---------------------------------------------------------------------------
export function inferProvider(model: string): ProviderId {
  if (model.startsWith('claude-')) return 'anthropic'
  if (model.startsWith('gpt-') || /^o\d/.test(model)) return 'openai'
  if (model.startsWith('gemini-')) return 'google'
  if (model.startsWith('llama') || model.startsWith('mixtral') || model.startsWith('whisper-large'))
    return 'groq'
  throw new Error(`Cannot infer provider for model: "${model}". Add it to pricing.ts.`)
}
