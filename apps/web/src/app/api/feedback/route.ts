import type { NextRequest } from 'next/server'

import { getAuthUser } from '@/lib/auth'
import { createChatPersistenceContext } from '@/lib/chat-persistence'
import { recordRoutingFeedback } from '@/lib/ai/routing-learning'
import { clientAppFromHeaders } from '@/lib/client-app'
import { createRawServerClient } from '@/lib/db'

export const runtime = 'nodejs'

interface FeedbackBody {
  conversationId?: string
  messageId?: string
  rating?: 'up' | 'down'
  note?: string
}

export async function POST(req: NextRequest) {
  let body: FeedbackBody

  try {
    body = (await req.json()) as FeedbackBody
  } catch {
    return new Response('Invalid request body', { status: 400 })
  }

  if (!body.conversationId || !body.messageId || (body.rating !== 'up' && body.rating !== 'down')) {
    return new Response('Invalid feedback payload', { status: 400 })
  }

  const user = await getAuthUser()
  if (!user?.id) {
    return Response.json(
      { ok: false, saved: false, reason: 'authentication_required' },
      { status: 401 }
    )
  }

  const context = await createChatPersistenceContext({
    conversationId: body.conversationId,
    mode: 'feedback',
    title: 'Feedback conversation',
    clientApp: clientAppFromHeaders(req.headers),
  })
  if (!context) {
    return Response.json(
      { ok: true, saved: false, synced: false, reason: 'conversation_not_synced' },
      { status: 202 }
    )
  }

  try {
    const db = createRawServerClient()
    const { data: existingFeedback, error: existingFeedbackError } = await db
      .from('message_feedback')
      .select('rating')
      .eq('user_id', context.userId)
      .eq('conversation_id', context.conversationId)
      .eq('message_client_id', body.messageId)
      .maybeSingle()
    if (existingFeedbackError) throw existingFeedbackError

    const { data: message, error: messageError } = await db
      .from('messages')
      .select('id')
      .eq('conversation_id', context.conversationId)
      .eq('client_message_id', body.messageId)
      .eq('role', 'assistant')
      .maybeSingle()
    if (messageError) throw messageError

    const { data, error } = await db
      .from('message_feedback')
      .upsert(
        {
          user_id: context.userId,
          conversation_id: context.conversationId,
          client_app: context.clientApp,
          message_id: message?.id ?? null,
          message_client_id: body.messageId,
          rating: body.rating,
          note: body.note ?? null,
        },
        { onConflict: 'user_id,conversation_id,message_client_id' }
      )
      .select('id,message_id,rating,updated_at')
      .single()

    if (error) throw error
    const routingLearningUpdated = await recordRoutingFeedback({
      userId: context.userId,
      conversationId: context.conversationId,
      assistantMessageId: message?.id ?? null,
      previousRating:
        existingFeedback?.rating === 'up' || existingFeedback?.rating === 'down'
          ? existingFeedback.rating
          : null,
      nextRating: body.rating,
    })

    return Response.json({
      ok: true,
      saved: true,
      routingLearningUpdated,
      feedbackId: data.id,
      linkedMessageId: data.message_id,
      rating: data.rating,
      updatedAt: data.updated_at,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[/api/feedback] error:', message)
    return Response.json({ ok: false, saved: false, reason: message }, { status: 500 })
  }
}
