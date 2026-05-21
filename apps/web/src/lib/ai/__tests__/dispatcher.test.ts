import { describe, expect, it, vi, beforeEach, type MockedFunction } from 'vitest'

import type { GenerationRequest, GenerationResult } from '../types'
import { AIProviderError } from '../types'

// ---------------------------------------------------------------------------
// Mock the provider modules — these must be set up before importing index.ts
// ---------------------------------------------------------------------------
vi.mock('../providers/anthropic', () => ({
  generateWithAnthropic: vi.fn(),
  streamWithAnthropic: vi.fn(),
}))

vi.mock('../providers/openai', () => ({
  generateWithOpenAI: vi.fn(),
  streamWithOpenAI: vi.fn(),
}))

vi.mock('../providers/google', () => ({
  generateWithGoogle: vi.fn(),
  streamWithGoogle: vi.fn(),
}))

vi.mock('../providers/groq', () => ({
  generateWithGroq: vi.fn(),
  streamWithGroq: vi.fn(),
}))

// Mock env so server env doesn't blow up in test
vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({
    ANTHROPIC_API_KEY: 'test-anthropic',
    OPENAI_API_KEY: 'test-openai',
    HELICONE_API_KEY: undefined,
  }),
  publicEnv: {
    NEXT_PUBLIC_SUPABASE_URL: 'https://test.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  },
}))

import { generate, stream } from '../index'
import { generateWithAnthropic } from '../providers/anthropic'
import { generateWithOpenAI } from '../providers/openai'
import { generateWithGoogle } from '../providers/google'
import { generateWithGroq } from '../providers/groq'

const mockAnthropicGenerate = generateWithAnthropic as MockedFunction<typeof generateWithAnthropic>
const mockOpenAIGenerate = generateWithOpenAI as MockedFunction<typeof generateWithOpenAI>
const mockGoogleGenerate = generateWithGoogle as MockedFunction<typeof generateWithGoogle>
const mockGroqGenerate = generateWithGroq as MockedFunction<typeof generateWithGroq>

function makeRequest(model: string): GenerationRequest {
  return {
    messages: [{ role: 'user', content: 'Hello' }],
    model,
    userId: 'user_test',
    conversationId: 'conv_test',
    idempotencyKey: 'idem_test',
  }
}

function makeResult(provider: GenerationResult['provider'], model: string): GenerationResult {
  return {
    text: 'Hello!',
    usage: { inputTokens: 10, outputTokens: 5 },
    finishReason: 'stop',
    provider,
    model,
    costUsdMicros: 100,
  }
}

describe('generate() dispatcher', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('dispatches claude- models to Anthropic', async () => {
    const req = makeRequest('claude-sonnet-4-6')
    const expected = makeResult('anthropic', 'claude-sonnet-4-6')
    mockAnthropicGenerate.mockResolvedValueOnce(expected)

    const result = await generate(req)

    expect(mockAnthropicGenerate).toHaveBeenCalledOnce()
    expect(mockOpenAIGenerate).not.toHaveBeenCalled()
    expect(result.provider).toBe('anthropic')
  })

  it('dispatches gpt- models to OpenAI', async () => {
    const req = makeRequest('gpt-4o-mini')
    const expected = makeResult('openai', 'gpt-4o-mini')
    mockOpenAIGenerate.mockResolvedValueOnce(expected)

    const result = await generate(req)

    expect(mockOpenAIGenerate).toHaveBeenCalledOnce()
    expect(mockAnthropicGenerate).not.toHaveBeenCalled()
    expect(result.provider).toBe('openai')
  })

  it('dispatches gemini- models to Google', async () => {
    const req = makeRequest('gemini-2.0-flash')
    const expected = makeResult('google', 'gemini-2.0-flash')
    mockGoogleGenerate.mockResolvedValueOnce(expected)

    const result = await generate(req)

    expect(mockGoogleGenerate).toHaveBeenCalledOnce()
    expect(result.provider).toBe('google')
  })

  it('dispatches llama models to Groq', async () => {
    const req = makeRequest('llama-3.3-70b-versatile')
    const expected = makeResult('groq', 'llama-3.3-70b-versatile')
    mockGroqGenerate.mockResolvedValueOnce(expected)

    const result = await generate(req)

    expect(mockGroqGenerate).toHaveBeenCalledOnce()
    expect(result.provider).toBe('groq')
  })

  it('wraps provider errors as AIProviderError', async () => {
    const req = makeRequest('claude-sonnet-4-6')
    mockAnthropicGenerate.mockRejectedValueOnce(new Error('Connection timeout'))

    await expect(generate(req)).rejects.toThrow(AIProviderError)
  })

  it('throws for unknown model prefix', async () => {
    const req = makeRequest('unknown-model-xyz')
    await expect(generate(req)).rejects.toThrow('Cannot infer provider')
  })
})

describe('stream() dispatcher', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('dispatches claude- models to Anthropic stream', async () => {
    const req = makeRequest('claude-sonnet-4-6')
    const chunks = [
      { type: 'text-delta' as const, textDelta: 'Hello' },
      { type: 'finish' as const, result: makeResult('anthropic', 'claude-sonnet-4-6') },
    ]

    const { streamWithAnthropic: mockStreamAnthropic } = await import('../providers/anthropic')
    ;(mockStreamAnthropic as MockedFunction<typeof mockStreamAnthropic>).mockImplementationOnce(
      async function* () {
        yield* chunks
      }
    )

    const received: typeof chunks = []
    for await (const chunk of stream(req)) {
      received.push(chunk as (typeof chunks)[number])
    }

    expect(received).toHaveLength(2)
    expect(received[0]?.type).toBe('text-delta')
    expect(received[1]?.type).toBe('finish')
  })
})
