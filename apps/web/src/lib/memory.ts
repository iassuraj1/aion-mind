import { createRawServerClient } from '@/lib/db'

import type { ChatPersistenceContext } from './chat-persistence'
import type { CoreMessage } from './ai/types'

export interface MemoryRow {
  id: string
  memory_key: string
  content: string
  importance: number
  category: string
  last_referenced_at: string | null
  created_at: string
}

export interface ExtractedMemory {
  memoryKey: string
  content: string
  category: string
  importance: number
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'but',
  'by',
  'for',
  'from',
  'how',
  'i',
  'in',
  'is',
  'it',
  'me',
  'my',
  'of',
  'on',
  'or',
  'that',
  'the',
  'this',
  'to',
  'what',
  'with',
  'you',
  'your',
])

const SECRET_RE =
  /\b(api[_ -]?key|secret|password|passcode|token|bearer|private[_ -]?key|service[_ -]?role|sk_[a-z0-9]|sbp_[a-z0-9]|AIza[0-9A-Za-z_-]+)/i
const EPHEMERAL_RE =
  /^(fix|debug|read|open|upload|create|generate|test|check|restart|run|show|tell|explain|summarize)\b/i

function messagePartText(part: unknown): string {
  if (!part || typeof part !== 'object') return ''
  if (!('type' in part) || part.type !== 'text') return ''
  return 'text' in part && typeof part.text === 'string' ? part.text : ''
}

function messageText(message: CoreMessage | null): string {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content))
    return message.content.map(messagePartText).filter(Boolean).join(' ')
  return ''
}

function keywords(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9][a-z0-9_-]{2,}/g) ?? []
  return [...new Set(words.filter((word) => !STOP_WORDS.has(word)))]
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function cleanFragment(text: string): string {
  return normalizeWhitespace(text)
    .replace(/^["'`]+|["'`.!?]+$/g, '')
    .replace(/^(that|to|about)\s+/i, '')
    .trim()
}

function sentenceFragments(text: string): string[] {
  return normalizeWhitespace(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map(cleanFragment)
    .filter(Boolean)
}

function normalizeMemoryKey(category: string, content: string): string {
  return `${category}:${content}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 220)
}

function titleCaseName(value: string): string {
  return cleanFragment(value)
    .split(/\s+/)
    .slice(0, 4)
    .map((part) => (part ? `${part[0]!.toUpperCase()}${part.slice(1)}` : part))
    .join(' ')
}

function compactFact(value: string, maxLength = 180): string {
  const cleaned = cleanFragment(value)
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1).trimEnd()}.` : cleaned
}

function addMemory(
  memories: Map<string, ExtractedMemory>,
  category: string,
  content: string,
  importance: number
): void {
  const fact = compactFact(content)
  const cleaned = /[.!?]$/.test(fact) ? fact : `${fact}.`
  if (cleaned.length < 8 || SECRET_RE.test(cleaned)) return
  const memoryKey = normalizeMemoryKey(category, cleaned)
  if (!memoryKey || memories.has(memoryKey)) return

  memories.set(memoryKey, {
    memoryKey,
    content: cleaned,
    category,
    importance,
  })
}

function extractFromFragment(fragment: string, memories: Map<string, ExtractedMemory>): void {
  if (SECRET_RE.test(fragment)) return

  let match = /\b(?:remember that|please remember|note that)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'general', compactFact(match[1]), 9)
    return
  }

  match = /\b(?:my name is|call me)\s+([a-z][a-z0-9 _.-]{1,40})/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'identity', `User's name is ${titleCaseName(match[1])}.`, 10)
  }

  match = /\b(?:i live in|i am from|i'm from|my location is)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'identity', `User is based in ${compactFact(match[1], 100)}.`, 8)
  }

  match = /\b(?:i prefer|i like|i love)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'preferences', `User prefers ${compactFact(match[1])}.`, 8)
  }

  match = /\b(?:i do not like|i don't like|i dislike|i hate)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'preferences', `User dislikes ${compactFact(match[1])}.`, 8)
  }

  match = /\b(?:please always|always)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'preferences', `User prefers that Aion always ${compactFact(match[1])}.`, 8)
  }

  match = /\b(?:please never|never|don't|do not)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'preferences', `User prefers that Aion never ${compactFact(match[1])}.`, 8)
  }

  match = /\b(?:my project is|project is called)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'projects', `User's project is ${compactFact(match[1])}.`, 9)
  }

  match =
    /\b(?:i am building|i'm building|we are building|we're building|my app uses|my project uses|this project uses)\s+(.+)/i.exec(
      fragment
    )
  if (match?.[1]) {
    addMemory(memories, 'projects', `User is building or using ${compactFact(match[1])}.`, 8)
  }

  match = /\b(?:my goal is|i want to|i am trying to|i'm trying to)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    const goal = compactFact(match[1])
    if (!EPHEMERAL_RE.test(goal)) {
      addMemory(memories, 'goals', `User wants to ${goal}.`, 7)
    }
  }

  match = /\b(?:i work as|my job is|i am a|i'm a)\s+(.+)/i.exec(fragment)
  if (match?.[1]) {
    addMemory(memories, 'work', `User works as or identifies as ${compactFact(match[1], 120)}.`, 7)
  }
}

export function extractMemoriesFromTurn(params: {
  userMessage: CoreMessage | null
}): ExtractedMemory[] {
  const userText = messageText(params.userMessage)
  if (!userText || SECRET_RE.test(userText)) return []

  const memories = new Map<string, ExtractedMemory>()
  for (const fragment of sentenceFragments(userText)) {
    extractFromFragment(fragment, memories)
  }

  return [...memories.values()].slice(0, 6)
}

function scoreMemory(memory: MemoryRow, queryKeywords: string[]): number {
  if (queryKeywords.length === 0) return 0
  const text = `${memory.category} ${memory.content}`.toLowerCase()
  const keywordScore = queryKeywords.reduce(
    (score, keyword) => (text.includes(keyword) ? score + 3 : score),
    0
  )
  const recencyScore = memory.last_referenced_at ? 1 : 0
  return keywordScore + memory.importance + recencyScore
}

export async function retrieveRelevantMemories(params: {
  context: ChatPersistenceContext | null
  userMessage: CoreMessage | null
  limit?: number
}): Promise<MemoryRow[]> {
  if (!params.context) return []

  try {
    const db = createRawServerClient()
    const { data, error } = await db
      .from('memories')
      .select('id, memory_key, content, importance, category, last_referenced_at, created_at')
      .eq('user_id', params.context.userId)
      .order('importance', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) throw error

    const queryKeywords = keywords(messageText(params.userMessage))
    const memories = (data ?? []) as MemoryRow[]
    const relevant = memories
      .map((memory) => ({ memory, score: scoreMemory(memory, queryKeywords) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, params.limit ?? 6)
      .map((item) => item.memory)

    if (relevant.length > 0) {
      await db
        .from('memories')
        .update({ last_referenced_at: new Date().toISOString() })
        .eq('user_id', params.context.userId)
        .in(
          'id',
          relevant.map((memory) => memory.id)
        )
    }

    return relevant
  } catch (error) {
    console.warn('[/api/chat] memory retrieval unavailable:', error)
    return []
  }
}

export async function storeExtractedMemories(params: {
  context: ChatPersistenceContext | null
  memories: ExtractedMemory[]
}): Promise<number> {
  if (!params.context || params.memories.length === 0) return 0

  try {
    const db = createRawServerClient()
    const rows = params.memories.map((memory) => ({
      user_id: params.context!.userId,
      memory_key: memory.memoryKey,
      content: memory.content,
      importance: memory.importance,
      category: memory.category,
      client_app: params.context!.clientApp,
      source_conversation_id: params.context!.conversationId,
    }))

    const { error } = await db.from('memories').upsert(rows, { onConflict: 'user_id,memory_key' })

    if (error) throw error

    await db
      .from('conversations')
      .update({ memory_extracted_at: new Date().toISOString() })
      .eq('id', params.context.conversationId)
      .eq('user_id', params.context.userId)

    return rows.length
  } catch (error) {
    console.warn('[/api/chat] memory extraction unavailable:', error)
    return 0
  }
}

export async function extractAndStoreMemories(params: {
  context: ChatPersistenceContext | null
  userMessage: CoreMessage | null
}): Promise<number> {
  const memories = extractMemoriesFromTurn({ userMessage: params.userMessage })
  return storeExtractedMemories({
    context: params.context,
    memories,
  })
}

export function formatMemoryContext(memories: MemoryRow[]): string {
  if (memories.length === 0) return ''

  const lines = memories.map(
    (memory) => `- [${memory.category}, importance ${memory.importance}/10] ${memory.content}`
  )

  return [
    'Relevant user memory:',
    ...lines,
    '',
    'Use these memories only when they are relevant. Do not mention memory retrieval unless the user asks.',
  ].join('\n')
}
