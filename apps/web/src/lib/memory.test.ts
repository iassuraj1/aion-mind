import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({
  createRawServerClient: vi.fn(),
}))

import { extractMemoriesFromTurn, formatMemoryContext } from './memory'
import type { CoreMessage } from './ai/types'

function user(content: string): CoreMessage {
  return { role: 'user', content }
}

describe('memory extraction', () => {
  it('extracts durable identity, project, and preference facts', () => {
    const memories = extractMemoriesFromTurn({
      userMessage: user('My name is Suraj. I am building Aion Mind. I prefer concise answers.'),
    })

    expect(memories.map((memory) => memory.category)).toEqual([
      'identity',
      'projects',
      'preferences',
    ])
    expect(memories.map((memory) => memory.content)).toEqual([
      "User's name is Suraj.",
      'User is building or using Aion Mind.',
      'User prefers concise answers.',
    ])
  })

  it('extracts explicit remember statements as high-importance memory', () => {
    const memories = extractMemoriesFromTurn({
      userMessage: user('Remember that my desktop and web app share the same Supabase database.'),
    })

    expect(memories).toHaveLength(1)
    expect(memories[0]?.category).toBe('general')
    expect(memories[0]?.importance).toBe(9)
    expect(memories[0]?.content).toBe('my desktop and web app share the same Supabase database.')
  })

  it('skips secret-like content', () => {
    const memories = extractMemoriesFromTurn({
      userMessage: user('Remember that my API key is sk_test_secret_value.'),
    })

    expect(memories).toEqual([])
  })
})

describe('memory context formatting', () => {
  it('formats retrieved memories for the system prompt', () => {
    const context = formatMemoryContext([
      {
        id: 'memory_1',
        memory_key: 'preferences-user-prefers-concise-answers',
        category: 'preferences',
        content: 'User prefers concise answers.',
        importance: 8,
        last_referenced_at: null,
        created_at: '2026-05-20T00:00:00.000Z',
      },
    ])

    expect(context).toContain('Relevant user memory:')
    expect(context).toContain('[preferences, importance 8/10] User prefers concise answers.')
  })
})
