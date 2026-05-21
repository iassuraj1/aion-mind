import { describe, expect, it } from 'vitest'

import { formatModelDecision, resolveModelDecision, shouldUseConsensus } from '../routing'
import type { CoreMessage } from '../types'

const generalMessage: CoreMessage[] = [{ role: 'user', content: 'Hello, can you help me?' }]

describe('auto model routing', () => {
  it('routes fast general tasks to Gemini', () => {
    const decision = resolveModelDecision('auto', generalMessage, {
      GOOGLE_AI_API_KEY: 'test-google',
    })

    expect(decision.model).toBe('gemini-2.0-flash-lite')
    expect(decision.candidateModels).toEqual(['gemini-2.0-flash-lite'])
    expect(decision.taskType).toBe('general')
    expect(decision.confidence).toBeGreaterThanOrEqual(0.65)
    expect(shouldUseConsensus(decision)).toBe(false)
    expect(formatModelDecision(decision)).toBe(
      'Aion used Gemini because this was a fast general task.'
    )
  })

  it('keeps high-confidence auto decisions on one model even when other providers are configured', () => {
    const decision = resolveModelDecision('auto', generalMessage, {
      GOOGLE_AI_API_KEY: 'test-google',
      OPENAI_API_KEY: 'test-openai',
    })

    expect(decision.candidateModels).toEqual(['gemini-2.0-flash-lite'])
    expect(shouldUseConsensus(decision)).toBe(false)
    expect(formatModelDecision(decision)).toBe(
      'Aion used Gemini because this was a fast general task.'
    )
  })

  it('uses automatic top-2 consensus when auto routing confidence is low', () => {
    const messages: CoreMessage[] = [
      {
        role: 'user',
        content: 'Compare options and write a plan to debug this API error.',
      },
    ]
    const decision = resolveModelDecision('auto', messages, {
      GOOGLE_AI_API_KEY: 'test-google',
      OPENAI_API_KEY: 'test-openai',
    })

    expect(decision.taskType).toBe('coding')
    expect(decision.confidence).toBeLessThan(0.65)
    expect(decision.candidateModels).toEqual(['gpt-4o-mini', 'gemini-2.5-flash'])
    expect(shouldUseConsensus(decision)).toBe(true)
    expect(formatModelDecision(decision)).toBe(
      'Aion compared GPT-4o mini and Gemini because this looked like a coding or debugging task.'
    )
  })

  it('uses the consensus routing mode for top-2 comparison copy', () => {
    const decision = resolveModelDecision('consensus', generalMessage, {
      GOOGLE_AI_API_KEY: 'test-google',
      OPENAI_API_KEY: 'test-openai',
    })

    expect(decision.requestedModel).toBe('consensus')
    expect(decision.isAuto).toBe(true)
    expect(decision.candidateModels).toEqual(['gemini-2.0-flash-lite', 'gpt-4o-mini'])
    expect(shouldUseConsensus(decision)).toBe(true)
    expect(formatModelDecision(decision)).toBe(
      'Aion compared Gemini and GPT-4o mini because this was a fast general task.'
    )
  })

  it('routes coding tasks to GPT-4o mini when OpenAI is configured', () => {
    const messages: CoreMessage[] = [
      { role: 'user', content: 'Fix this TypeScript error in my React component.' },
    ]

    const decision = resolveModelDecision('auto', messages, {
      OPENAI_API_KEY: 'test-openai',
      GOOGLE_AI_API_KEY: 'test-google',
    })

    expect(decision.model).toBe('gpt-4o-mini')
    expect(decision.candidateModels).toEqual(['gpt-4o-mini'])
    expect(decision.taskType).toBe('coding')
    expect(decision.usedFallback).toBe(false)
  })

  it('reduces priority for models downvoted on the detected task type', () => {
    const messages: CoreMessage[] = [
      { role: 'user', content: 'Fix this TypeScript bug in my app.' },
    ]

    const decision = resolveModelDecision(
      'auto',
      messages,
      {
        OPENAI_API_KEY: 'test-openai',
        ANTHROPIC_API_KEY: 'test-anthropic',
        GOOGLE_AI_API_KEY: 'test-google',
      },
      {
        learning: [
          {
            taskType: 'coding',
            model: 'gpt-4o-mini',
            score: -1,
            upvotes: 0,
            downvotes: 3,
            sampleCount: 3,
          },
        ],
      }
    )

    expect(decision.model).toBe('claude-sonnet-4-6')
    expect(decision.candidateModels).toEqual(['claude-sonnet-4-6'])
    expect(formatModelDecision(decision)).toContain(
      'recent feedback adjusted coding routing toward Claude'
    )
  })

  it('falls back to Gemini when the preferred coding provider is not configured', () => {
    const messages: CoreMessage[] = [{ role: 'user', content: 'Debug this API exception.' }]

    const decision = resolveModelDecision('auto', messages, { GOOGLE_AI_API_KEY: 'test-google' })

    expect(decision.model).toBe('gemini-2.5-flash')
    expect(decision.usedFallback).toBe(true)
    expect(formatModelDecision(decision)).toContain('best configured fallback')
  })

  it('normalizes manual model aliases without auto routing', () => {
    const decision = resolveModelDecision('llama-3.3-70b', generalMessage, {
      GROQ_API_KEY: 'test-groq',
    })

    expect(decision.model).toBe('llama-3.3-70b-versatile')
    expect(decision.isAuto).toBe(false)
    expect(decision.confidence).toBe(1)
  })
})
