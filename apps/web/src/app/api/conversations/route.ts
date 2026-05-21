import { getAuthUser } from '@/lib/auth'
import { createRawServerClient } from '@/lib/db'

export const runtime = 'nodejs'

type ChatRole = 'user' | 'assistant'
type FeedbackRating = 'up' | 'down'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

interface ConversationRow {
  id: string
  title: string | null
  created_at: string
  updated_at: string
}

interface ArchivedConversationRow {
  id: string
}

interface MessageRow {
  id: string
  conversation_id: string
  role: ChatRole | string
  content: unknown
  client_message_id: string | null
  created_at: string
}

interface FeedbackRow {
  conversation_id: string
  message_client_id: string
  rating: FeedbackRating | string
}

function timestamp(value: string): number {
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : Date.now()
}

function textFromPart(part: unknown): string {
  if (!part || typeof part !== 'object') return ''
  if (!('type' in part)) return ''
  if (part.type !== 'text') return ''
  return 'text' in part && typeof part.text === 'string' ? part.text : ''
}

function textFromContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (!content || typeof content !== 'object') return ''

  if ('type' in content && content.type === 'text') {
    return 'text' in content && typeof content.text === 'string' ? content.text : ''
  }

  if (
    'type' in content &&
    content.type === 'parts' &&
    'parts' in content &&
    Array.isArray(content.parts)
  ) {
    return content.parts.map(textFromPart).filter(Boolean).join(' ')
  }

  return ''
}

function unsynced(error?: string) {
  return Response.json({
    synced: false,
    conversations: [],
    messages: {},
    ...(error ? { error } : {}),
  })
}

export async function GET() {
  let user: Awaited<ReturnType<typeof getAuthUser>>

  try {
    user = await getAuthUser()
  } catch {
    return unsynced('Authentication is unavailable.')
  }

  if (!user?.id) {
    return unsynced('Sign in to sync conversations.')
  }

  try {
    const db = createRawServerClient()
    const { data: conversationRows, error: conversationError } = await db
      .from('conversations')
      .select('id,title,created_at,updated_at')
      .eq('user_id', user.id)
      .eq('archived', false)
      .order('updated_at', { ascending: false })
      .limit(100)

    if (conversationError) throw conversationError

    const { data: archivedRows, error: archivedError } = await db
      .from('conversations')
      .select('id')
      .eq('user_id', user.id)
      .eq('archived', true)
      .order('updated_at', { ascending: false })
      .limit(200)

    if (archivedError) throw archivedError

    const rows = (conversationRows ?? []) as ConversationRow[]
    const conversationIds = rows.map((conversation) => conversation.id)
    const messages: Record<string, unknown[]> = Object.fromEntries(
      conversationIds.map((conversationId) => [conversationId, []])
    )

    if (conversationIds.length > 0) {
      const { data: feedbackRows, error: feedbackError } = await db
        .from('message_feedback')
        .select('conversation_id,message_client_id,rating')
        .eq('user_id', user.id)
        .in('conversation_id', conversationIds)

      if (feedbackError) throw feedbackError

      const feedbackByClientId = new Map<string, FeedbackRating>()
      for (const feedback of (feedbackRows ?? []) as FeedbackRow[]) {
        if (feedback.rating !== 'up' && feedback.rating !== 'down') continue
        feedbackByClientId.set(
          `${feedback.conversation_id}:${feedback.message_client_id}`,
          feedback.rating
        )
      }

      const { data: messageRows, error: messageError } = await db
        .from('messages')
        .select('id,conversation_id,role,content,client_message_id,created_at')
        .in('conversation_id', conversationIds)
        .in('role', ['user', 'assistant'])
        .order('created_at', { ascending: true })

      if (messageError) throw messageError

      for (const row of (messageRows ?? []) as MessageRow[]) {
        if (row.role !== 'user' && row.role !== 'assistant') continue

        const clientMessageId = row.client_message_id ?? row.id
        const feedback =
          row.role === 'assistant'
            ? feedbackByClientId.get(`${row.conversation_id}:${clientMessageId}`)
            : undefined

        messages[row.conversation_id]?.push({
          id: clientMessageId,
          role: row.role,
          content: textFromContent(row.content),
          createdAt: timestamp(row.created_at),
          ...(feedback ? { feedback } : {}),
        })
      }
    }

    return Response.json({
      synced: true,
      conversations: rows.map((conversation) => ({
        id: conversation.id,
        title: conversation.title ?? 'New conversation',
        createdAt: timestamp(conversation.created_at),
        updatedAt: timestamp(conversation.updated_at),
      })),
      messages,
      archivedConversationIds: ((archivedRows ?? []) as ArchivedConversationRow[]).map(
        (conversation) => conversation.id
      ),
    })
  } catch (error) {
    console.warn('[/api/conversations] Supabase sync unavailable:', error)
    return unsynced('Supabase sync is unavailable.')
  }
}

export async function DELETE(request: Request) {
  let user: Awaited<ReturnType<typeof getAuthUser>>

  try {
    user = await getAuthUser()
  } catch {
    return unsynced('Authentication is unavailable.')
  }

  if (!user?.id) {
    return unsynced('Sign in to sync conversations.')
  }

  const conversationId = new URL(request.url).searchParams.get('id')
  if (!conversationId || !UUID_RE.test(conversationId)) {
    return Response.json({ synced: false, error: 'Invalid conversation id.' }, { status: 400 })
  }

  try {
    const db = createRawServerClient()
    const { error } = await db
      .from('conversations')
      .update({
        archived: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversationId)
      .eq('user_id', user.id)

    if (error) throw error

    return Response.json({ synced: true })
  } catch (error) {
    console.warn('[/api/conversations] failed to archive conversation:', error)
    return unsynced('Supabase sync is unavailable.')
  }
}
