import { getAuthUser } from '@/lib/auth'
import { createRawServerClient } from '@/lib/db'
import type { Json } from '@/types/supabase'

import type { ConsensusResult } from './ai/consensus'
import { inferProvider } from './ai/pricing'
import type { ModelDecision } from './ai/routing'
import type { CoreMessage, GenerationResult } from './ai/types'
import type { ClientApp } from './client-app'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export interface ChatPersistenceContext {
  userId: string
  conversationId: string
  clientApp: ClientApp
}

export interface ModelRunLog {
  role: 'candidate' | 'judge'
  status: 'success' | 'error' | 'stopped'
  model: string
  selected?: boolean
  result?: GenerationResult
  outputText?: string
  errorMessage?: string
  latencyMs?: number | undefined
}

export interface ModelDecisionLatencySummary {
  routingLatencyMs: number | null
  memoryLatencyMs: number | null
  modelLatencyMs: number | null
  judgeLatencyMs: number | null
  totalLatencyMs: number | null
}

function isPersistableConversationId(conversationId: string): boolean {
  return UUID_RE.test(conversationId)
}

function messagePartText(part: unknown): string {
  if (!part || typeof part !== 'object') return ''
  if (!('type' in part) || part.type !== 'text') return ''
  return 'text' in part && typeof part.text === 'string' ? part.text : ''
}

function messageText(message: CoreMessage): string {
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content))
    return message.content.map(messagePartText).filter(Boolean).join(' ')
  return ''
}

function sanitizeContent(content: CoreMessage['content']): Json {
  if (typeof content === 'string') return { type: 'text', text: content }
  if (!Array.isArray(content)) return { type: 'unknown' }

  return {
    type: 'parts',
    parts: content.map((part) => {
      if (!part || typeof part !== 'object') return { type: 'unknown' }
      if (!('type' in part)) return { type: 'unknown' }
      if (part.type === 'image') {
        return {
          type: 'image',
          mimeType: 'mimeType' in part && typeof part.mimeType === 'string' ? part.mimeType : null,
          image: '[omitted]',
        }
      }
      if (part.type === 'file') {
        return {
          type: 'file',
          filename: 'filename' in part && typeof part.filename === 'string' ? part.filename : null,
          mimeType: 'mimeType' in part && typeof part.mimeType === 'string' ? part.mimeType : null,
          data: '[omitted]',
        }
      }
      return part as unknown as Json
    }),
  }
}

function safeInferProvider(model: string): string {
  try {
    return inferProvider(model)
  } catch {
    return 'unknown'
  }
}

export function getLastUserMessage(messages: CoreMessage[]): CoreMessage | null {
  return [...messages].reverse().find((message) => message.role === 'user') ?? null
}

export function titleFromUserMessage(message: CoreMessage | null): string {
  const text = message ? messageText(message).trim() : ''
  return text ? text.slice(0, 80) : 'New conversation'
}

export async function createChatPersistenceContext(params: {
  conversationId: string
  mode: string
  title: string
  clientApp: ClientApp
}): Promise<ChatPersistenceContext | null> {
  if (!isPersistableConversationId(params.conversationId)) return null

  try {
    const user = await getAuthUser()
    if (!user?.id || !user.email) return null

    const db = createRawServerClient()

    const { error: userError } = await db.from('users').upsert(
      {
        id: user.id,
        email: user.email,
        display_name: user.displayName,
      },
      { onConflict: 'id' }
    )
    if (userError) throw userError

    const { error: conversationError } = await db.from('conversations').upsert(
      {
        id: params.conversationId,
        user_id: user.id,
        title: params.title,
        mode: params.mode,
        client_app: params.clientApp,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    )
    if (conversationError) throw conversationError

    return { userId: user.id, conversationId: params.conversationId, clientApp: params.clientApp }
  } catch (error) {
    console.warn('[/api/chat] Supabase persistence disabled for this request:', error)
    return null
  }
}

async function touchConversation(context: ChatPersistenceContext): Promise<void> {
  try {
    const db = createRawServerClient()
    await db
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', context.conversationId)
      .eq('user_id', context.userId)
  } catch {
    // Message persistence is the important path; sorting freshness is best-effort.
  }
}

export async function persistUserMessage(
  context: ChatPersistenceContext | null,
  message: CoreMessage | null,
  clientMessageId?: string
): Promise<string | null> {
  if (!context || !message) return null

  try {
    const db = createRawServerClient()
    const { data, error } = await db
      .from('messages')
      .insert({
        conversation_id: context.conversationId,
        client_app: context.clientApp,
        role: 'user',
        content: sanitizeContent(message.content),
        mode: null,
        client_message_id: clientMessageId ?? null,
      })
      .select('id')
      .single()
    if (error) throw error
    await touchConversation(context)
    return data.id
  } catch (error) {
    console.warn('[/api/chat] failed to persist user message:', error)
    return null
  }
}

export async function persistAssistantMessage(
  context: ChatPersistenceContext | null,
  params: {
    content: string
    result: GenerationResult
    mode: string
    clientMessageId?: string
    isError?: boolean
  }
): Promise<string | null> {
  if (!context) return null

  try {
    const db = createRawServerClient()
    const { data, error } = await db
      .from('messages')
      .insert({
        conversation_id: context.conversationId,
        client_app: context.clientApp,
        role: 'assistant',
        content: { type: 'text', text: params.content },
        provider: params.result.provider,
        model: params.result.model,
        mode: params.mode,
        input_tokens: params.result.usage.inputTokens,
        output_tokens: params.result.usage.outputTokens,
        cost_usd_micros: params.result.costUsdMicros,
        finish_reason: params.result.finishReason,
        is_error: params.isError ?? false,
        client_message_id: params.clientMessageId ?? null,
      })
      .select('id')
      .single()
    if (error) throw error
    await touchConversation(context)
    return data.id
  } catch (error) {
    console.warn('[/api/chat] failed to persist assistant message:', error)
    return null
  }
}

export async function persistModelDecision(
  context: ChatPersistenceContext | null,
  params: {
    decision: ModelDecision
    assistantMessageId: string | null
    routingSource: string
    consensus?: ConsensusResult
    latency?: ModelDecisionLatencySummary
  }
): Promise<string | null> {
  if (!context) return null

  const selectedModel = params.consensus?.judge.selectedModel ?? params.decision.model

  try {
    const db = createRawServerClient()
    const { data, error } = await db
      .from('model_decisions')
      .insert({
        user_id: context.userId,
        conversation_id: context.conversationId,
        client_app: context.clientApp,
        assistant_message_id: params.assistantMessageId,
        requested_model: params.decision.requestedModel,
        selected_model: selectedModel,
        selected_provider: inferProvider(selectedModel),
        task_type: params.decision.taskType,
        reason: params.decision.reason,
        confidence: params.decision.confidence,
        candidate_models: params.decision.candidateModels as Json,
        candidate_labels: params.decision.candidateLabels as Json,
        used_consensus: Boolean(params.consensus),
        used_fallback:
          params.decision.usedFallback || Boolean(params.consensus?.judge.usedFallback),
        judge_model: params.consensus?.judge.model ?? null,
        judge_selected_model: params.consensus?.judge.selectedModel ?? null,
        judge_confidence: params.consensus?.judge.confidence ?? null,
        judge_rationale: params.consensus?.judge.rationale ?? null,
        routing_source: params.routingSource,
        routing_latency_ms: params.latency?.routingLatencyMs ?? null,
        memory_latency_ms: params.latency?.memoryLatencyMs ?? null,
        model_latency_ms: params.latency?.modelLatencyMs ?? null,
        judge_latency_ms: params.latency?.judgeLatencyMs ?? null,
        total_latency_ms: params.latency?.totalLatencyMs ?? null,
      })
      .select('id')
      .single()
    if (error) throw error
    return data.id
  } catch (error) {
    console.warn('[/api/chat] failed to persist model decision:', error)
    return null
  }
}

export async function persistModelRuns(
  context: ChatPersistenceContext | null,
  params: {
    modelDecisionId: string | null
    assistantMessageId: string | null
    runs: ModelRunLog[]
  }
): Promise<number> {
  if (!context || params.runs.length === 0) return 0

  try {
    const db = createRawServerClient()
    const rows = params.runs.map((run) => {
      const result = run.result
      const latencyMs = run.latencyMs ?? result?.latencyMs ?? null

      return {
        user_id: context.userId,
        conversation_id: context.conversationId,
        model_decision_id: params.modelDecisionId,
        assistant_message_id: params.assistantMessageId,
        client_app: context.clientApp,
        role: run.role,
        status: run.status,
        provider: result?.provider ?? safeInferProvider(run.model),
        model: result?.model ?? run.model,
        selected: run.selected ?? false,
        output_text: result?.text ?? run.outputText ?? null,
        input_tokens: result?.usage.inputTokens ?? null,
        output_tokens: result?.usage.outputTokens ?? null,
        cost_usd_micros: result?.costUsdMicros ?? null,
        latency_ms: latencyMs,
        finish_reason: result?.finishReason ?? (run.status === 'stopped' ? 'stopped' : null),
        error_message: run.errorMessage ?? null,
      }
    })

    const { error } = await db.from('model_runs').insert(rows)
    if (error) throw error
    return rows.length
  } catch (error) {
    console.warn('[/api/chat] failed to persist model runs:', error)
    return 0
  }
}
