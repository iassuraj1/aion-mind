'use client'

import { useSearchParams } from 'next/navigation'
import { use, useEffect } from 'react'

import { ChatView } from '@/components/chat/chat-view'
import { useChatStore } from '@/stores/chat-store'

export default function ConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>
}) {
  const { conversationId } = use(params)
  const searchParams = useSearchParams()
  const prompt = searchParams.get('prompt')
  const ensureConversation = useChatStore((s) => s.ensureConversation)
  const hasHydrated = useChatStore((s) => s.hasHydrated)

  useEffect(() => {
    if (!hasHydrated) return
    const now = Date.now()
    ensureConversation({
      id: conversationId,
      title: 'New conversation',
      createdAt: now,
      updatedAt: now,
    })
  }, [conversationId, ensureConversation, hasHydrated])

  if (!hasHydrated) {
    return (
      <div className="text-muted-foreground flex flex-1 items-center justify-center text-sm">
        Loading conversation...
      </div>
    )
  }

  return prompt ? (
    <ChatView conversationId={conversationId} initialPrompt={prompt} />
  ) : (
    <ChatView conversationId={conversationId} />
  )
}
