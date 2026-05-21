import { describe, expect, it } from 'vitest'

import { ConsensusRunError, formatJudgeDecision, runTop2Consensus } from '../consensus'
import { resolveModelDecision } from '../routing'
import type { CoreMessage, GenerationRequest, GenerationResult, ProviderId } from '../types'

function providerFor(model: string): ProviderId {
  if (model.startsWith('gpt-')) return 'openai'
  if (model.startsWith('claude-')) return 'anthropic'
  if (model.startsWith('llama')) return 'groq'
  return 'google'
}

function makeResult(model: string, text: string): GenerationResult {
  return {
    text,
    usage: { inputTokens: 10, outputTokens: 5 },
    finishReason: 'stop',
    provider: providerFor(model),
    model,
    costUsdMicros: 100,
  }
}

function makeRequest(messages: CoreMessage[]): GenerationRequest {
  return {
    messages,
    model: 'gemini-2.5-flash',
    userId: 'user_test',
    conversationId: 'conv_test',
    idempotencyKey: 'idem_test',
  }
}

describe('top-2 consensus', () => {
  it('generates two candidates and lets a judge produce the final answer', async () => {
    const messages: CoreMessage[] = [{ role: 'user', content: 'Hello, can you help me?' }]
    const decision = resolveModelDecision('consensus', messages, {
      GOOGLE_AI_API_KEY: 'test-google',
      OPENAI_API_KEY: 'test-openai',
    })
    const calls: string[] = []

    const consensus = await runTop2Consensus(makeRequest(messages), decision, {
      env: {
        GOOGLE_AI_API_KEY: 'test-google',
        OPENAI_API_KEY: 'test-openai',
      },
      generateFn: async (req) => {
        calls.push(req.model)
        if (req.idempotencyKey.endsWith(':judge')) {
          return makeResult(
            req.model,
            JSON.stringify({
              selectedModel: 'gpt-4o-mini',
              confidence: 0.82,
              rationale: 'It was clearer and more direct.',
              finalAnswer: 'Final answer from the evaluator.',
            })
          )
        }

        return makeResult(req.model, `Candidate answer from ${req.model}.`)
      },
    })

    expect(calls).toEqual(['gemini-2.0-flash-lite', 'gpt-4o-mini', 'gemini-2.5-flash'])
    expect(consensus.text).toBe('Final answer from the evaluator.')
    expect(consensus.judge.selectedModel).toBe('gpt-4o-mini')
    expect(formatJudgeDecision(consensus)).toBe(
      'Judge: Gemini selected GPT-4o mini (82% confidence).'
    )
    expect(consensus.result.usage.inputTokens).toBe(30)
    expect(consensus.result.costUsdMicros).toBe(300)
    expect(consensus.runs.map((run) => `${run.role}:${run.status}:${run.model}`)).toEqual([
      'candidate:success:gemini-2.0-flash-lite',
      'candidate:success:gpt-4o-mini',
      'judge:success:gemini-2.5-flash',
    ])
    expect(consensus.runs.find((run) => run.model === 'gpt-4o-mini')?.selected).toBe(true)
  })

  it('falls back to the completed candidate when only one top-2 candidate succeeds', async () => {
    const messages: CoreMessage[] = [{ role: 'user', content: 'Fix this TypeScript bug.' }]
    const decision = resolveModelDecision('consensus', messages, {
      OPENAI_API_KEY: 'test-openai',
      GOOGLE_AI_API_KEY: 'test-google',
    })

    const consensus = await runTop2Consensus(makeRequest(messages), decision, {
      env: {
        OPENAI_API_KEY: 'test-openai',
        GOOGLE_AI_API_KEY: 'test-google',
      },
      generateFn: async (req) => {
        if (req.model === 'gpt-4o-mini') throw new Error('provider unavailable')
        return makeResult(req.model, 'Fallback candidate answer.')
      },
    })

    expect(consensus.text).toBe('Fallback candidate answer.')
    expect(consensus.judge.usedFallback).toBe(true)
    expect(consensus.candidates).toHaveLength(1)
    expect(consensus.runs.map((run) => run.status)).toEqual(['error', 'success'])
    expect(consensus.runs[0]?.errorMessage).toBe('provider unavailable')
    expect(consensus.runs[1]?.selected).toBe(true)
  })

  it('returns failed candidate runs when all candidates fail', async () => {
    const messages: CoreMessage[] = [
      { role: 'user', content: 'Compare options and write a plan to debug this API error.' },
    ]
    const decision = resolveModelDecision('auto', messages, {
      OPENAI_API_KEY: 'test-openai',
      GOOGLE_AI_API_KEY: 'test-google',
    })

    await expect(
      runTop2Consensus(makeRequest(messages), decision, {
        env: {
          OPENAI_API_KEY: 'test-openai',
          GOOGLE_AI_API_KEY: 'test-google',
        },
        generateFn: async (req) => {
          throw new Error(`failed ${req.model}`)
        },
      })
    ).rejects.toMatchObject({
      name: 'ConsensusRunError',
      runs: [
        {
          role: 'candidate',
          status: 'error',
          model: 'gpt-4o-mini',
          errorMessage: 'failed gpt-4o-mini',
        },
        {
          role: 'candidate',
          status: 'error',
          model: 'gemini-2.5-flash',
          errorMessage: 'failed gemini-2.5-flash',
        },
      ],
    } satisfies Partial<ConsensusRunError>)
  })
})
