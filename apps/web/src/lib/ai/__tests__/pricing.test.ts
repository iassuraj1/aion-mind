import { describe, expect, it } from 'vitest'

import { calculateCostMicros, inferProvider, PRICING } from '../pricing'

describe('inferProvider', () => {
  it('routes claude- models to anthropic', () => {
    expect(inferProvider('claude-sonnet-4-6')).toBe('anthropic')
    expect(inferProvider('claude-opus-4-7')).toBe('anthropic')
    expect(inferProvider('claude-haiku-4-5')).toBe('anthropic')
  })

  it('routes gpt- and o-series models to openai', () => {
    expect(inferProvider('gpt-4o')).toBe('openai')
    expect(inferProvider('gpt-4o-mini')).toBe('openai')
    expect(inferProvider('o1')).toBe('openai')
    expect(inferProvider('o3-mini')).toBe('openai')
  })

  it('routes gemini- models to google', () => {
    expect(inferProvider('gemini-2.0-flash')).toBe('google')
    expect(inferProvider('gemini-1.5-pro')).toBe('google')
  })

  it('routes llama and mixtral models to groq', () => {
    expect(inferProvider('llama-3.3-70b-versatile')).toBe('groq')
    expect(inferProvider('llama3-70b-8192')).toBe('groq')
    expect(inferProvider('mixtral-8x7b-32768')).toBe('groq')
  })

  it('throws for unknown models', () => {
    expect(() => inferProvider('unknown-model-xyz')).toThrow('Cannot infer provider')
  })
})

describe('calculateCostMicros', () => {
  it('calculates Claude Sonnet cost correctly', () => {
    // 1M input @ $3.00 + 1M output @ $15.00 = $18.00 = 18,000,000 micros
    const cost = calculateCostMicros('anthropic', 'claude-sonnet-4-6', 1_000_000, 1_000_000)
    expect(cost).toBe(18_000_000)
  })

  it('calculates GPT-4o-mini cost correctly', () => {
    // 1M input @ $0.15 + 1M output @ $0.60 = $0.75 = 750,000 micros
    const cost = calculateCostMicros('openai', 'gpt-4o-mini', 1_000_000, 1_000_000)
    expect(cost).toBe(750_000)
  })

  it('calculates Groq Llama cost correctly', () => {
    // 1M input @ $0.59 + 1M output @ $0.79 = $1.38 = 1,380,000 micros
    const cost = calculateCostMicros('groq', 'llama-3.3-70b-versatile', 1_000_000, 1_000_000)
    expect(cost).toBe(1_380_000)
  })

  it('returns 0 for unknown models (does not crash)', () => {
    expect(calculateCostMicros('anthropic', 'claude-unknown-99', 1000, 1000)).toBe(0)
  })

  it('strips 8-digit date suffix and falls back to base model', () => {
    // 'claude-haiku-4-5-20251001' → 'claude-haiku-4-5'
    const withSuffix = calculateCostMicros('anthropic', 'claude-haiku-4-5-20251001', 1_000_000, 0)
    const withoutSuffix = calculateCostMicros('anthropic', 'claude-haiku-4-5', 1_000_000, 0)
    expect(withSuffix).toBe(withoutSuffix)
    expect(withoutSuffix).toBeGreaterThan(0)
  })

  it('correctly weights input vs output tokens', () => {
    // Only output tokens (Claude Sonnet $15/M output)
    const outputOnly = calculateCostMicros('anthropic', 'claude-sonnet-4-6', 0, 1_000_000)
    expect(outputOnly).toBe(15_000_000)

    // Only input tokens (Claude Sonnet $3/M input)
    const inputOnly = calculateCostMicros('anthropic', 'claude-sonnet-4-6', 1_000_000, 0)
    expect(inputOnly).toBe(3_000_000)
  })
})

describe('PRICING table', () => {
  it('has entries for all four providers', () => {
    expect(Object.keys(PRICING)).toEqual(['anthropic', 'openai', 'google', 'groq'])
  })

  it('has no zero-price entries for generation models', () => {
    for (const [provider, models] of Object.entries(PRICING)) {
      for (const [model, pricing] of Object.entries(models)) {
        // Skip embeddings (output = 0 is valid)
        if (model.includes('embedding')) continue
        expect(pricing.inputPerMillion, `${provider}/${model} input price`).toBeGreaterThan(0)
        expect(pricing.outputPerMillion, `${provider}/${model} output price`).toBeGreaterThan(0)
      }
    }
  })
})
