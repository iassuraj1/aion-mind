import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({
  createRawServerClient: vi.fn(),
  reserveCredits: vi.fn(),
  finalizeCredits: vi.fn(),
  refundCredits: vi.fn(),
  InsufficientCreditsError: class InsufficientCreditsError extends Error {
    readonly code = 'INSUFFICIENT_CREDITS'
  },
}))

import { applyPlanGate, BillingGateError, estimateChatReservationCredits } from './billing'
import { resolveModelDecision } from './ai/routing'
import type { CoreMessage } from './ai/types'

const env = {
  GOOGLE_AI_API_KEY: 'test-google',
  OPENAI_API_KEY: 'test-openai',
}

const ambiguousMessages: CoreMessage[] = [
  {
    role: 'user',
    content: 'Compare options and write a plan to debug this API error.',
  },
]

describe('billing plan gate', () => {
  it('keeps free auto routing on one model when confidence is low', () => {
    const decision = resolveModelDecision('auto', ambiguousMessages, env)
    const gated = applyPlanGate({ decision, tier: 'free', requestedConsensus: true })

    expect(gated.useConsensus).toBe(false)
    expect(gated.decision.candidateModels).toEqual(['gpt-4o-mini'])
    expect(gated.decision.reason).toContain('current plan uses one model')
  })

  it('allows pro automatic top-2 consensus', () => {
    const decision = resolveModelDecision('auto', ambiguousMessages, env)
    const gated = applyPlanGate({ decision, tier: 'pro', requestedConsensus: true })

    expect(gated.useConsensus).toBe(true)
    expect(gated.decision.candidateModels).toEqual(['gpt-4o-mini', 'gemini-2.5-flash'])
  })

  it('keeps manual consensus studio-only', () => {
    const decision = resolveModelDecision('consensus', [{ role: 'user', content: 'Hello' }], env)

    expect(() => applyPlanGate({ decision, tier: 'pro', requestedConsensus: true })).toThrow(
      BillingGateError
    )
    expect(applyPlanGate({ decision, tier: 'studio', requestedConsensus: true }).useConsensus).toBe(
      true
    )
  })

  it('keeps highest-cost manual models studio-only', () => {
    const decision = resolveModelDecision('o1', [{ role: 'user', content: 'Think deeply.' }], env)

    expect(() => applyPlanGate({ decision, tier: 'free', requestedConsensus: false })).toThrow(
      BillingGateError
    )
    expect(() => applyPlanGate({ decision, tier: 'pro', requestedConsensus: false })).toThrow(
      BillingGateError
    )
    expect(
      applyPlanGate({ decision, tier: 'studio', requestedConsensus: false }).useConsensus
    ).toBe(false)
  })
})

describe('billing reservation estimate', () => {
  it('reserves credits for priced single-model calls', () => {
    const decision = resolveModelDecision('auto', [{ role: 'user', content: 'Hello' }], {
      GOOGLE_AI_API_KEY: 'test-google',
    })

    expect(
      estimateChatReservationCredits({
        messages: [{ role: 'user', content: 'Hello' }],
        decision,
        useConsensus: false,
      })
    ).toBeGreaterThan(0)
  })
})
