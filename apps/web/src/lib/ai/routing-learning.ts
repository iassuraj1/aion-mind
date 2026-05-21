import { getAuthUser } from '@/lib/auth'
import { createRawServerClient } from '@/lib/db'

import type { RoutingLearningSignal } from './routing'

type FeedbackRating = 'up' | 'down'

interface RoutingFeedbackRow {
  task_type: string
  model: string
  upvotes: number
  downvotes: number
  sample_count: number
  score: number | string
}

interface ModelDecisionFeedbackRow {
  task_type: string
  selected_model: string
}

function toNumber(value: number | string | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export async function getRoutingLearningSignals(): Promise<RoutingLearningSignal[]> {
  try {
    const user = await getAuthUser()
    if (!user?.id) return []

    const db = createRawServerClient()
    const { data, error } = await db
      .from('routing_model_feedback')
      .select('task_type,model,upvotes,downvotes,sample_count,score')
      .eq('user_id', user.id)
      .gt('sample_count', 0)
      .order('task_type', { ascending: true })
      .order('score', { ascending: false })

    if (error) throw error

    return ((data ?? []) as RoutingFeedbackRow[]).map((row) => ({
      taskType: row.task_type,
      model: row.model,
      upvotes: row.upvotes,
      downvotes: row.downvotes,
      sampleCount: row.sample_count,
      score: Math.max(-1, Math.min(1, toNumber(row.score))),
    }))
  } catch (error) {
    console.warn('[/api/chat] routing learning unavailable:', error)
    return []
  }
}

export async function recordRoutingFeedback(params: {
  userId: string
  conversationId: string
  assistantMessageId: string | null
  previousRating: FeedbackRating | null
  nextRating: FeedbackRating
}): Promise<boolean> {
  if (!params.assistantMessageId) return false
  if (params.previousRating === params.nextRating) return true

  try {
    const db = createRawServerClient()
    const { data: decision, error: decisionError } = await db
      .from('model_decisions')
      .select('task_type,selected_model')
      .eq('user_id', params.userId)
      .eq('conversation_id', params.conversationId)
      .eq('assistant_message_id', params.assistantMessageId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (decisionError) throw decisionError
    if (!decision) return false

    const row = decision as ModelDecisionFeedbackRow
    const { error } = await db.rpc('apply_routing_feedback', {
      p_user_id: params.userId,
      p_task_type: row.task_type,
      p_model: row.selected_model,
      p_previous_rating: params.previousRating,
      p_next_rating: params.nextRating,
    })

    if (error) throw error
    return true
  } catch (error) {
    console.warn('[/api/feedback] failed to update routing learning:', error)
    return false
  }
}
