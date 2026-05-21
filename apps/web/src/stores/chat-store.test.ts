import { describe, expect, it } from 'vitest'

import {
  compactChatSnapshot,
  compactPersistedStorageValue,
  mergeChatServerSnapshot,
  type Conversation,
  type Message,
} from './chat-store'

function makeConversation(id: string, updatedAt: number): Conversation {
  return {
    id,
    title: `Conversation ${id}`,
    createdAt: updatedAt,
    updatedAt,
  }
}

function makeMessage(id: string, content = `Message ${id}`): Message {
  return {
    id,
    role: 'user',
    content,
    createdAt: Number(id.replace(/\D/g, '') || 0),
    attachments: [
      {
        id: `attachment-${id}`,
        name: 'large-image.png',
        type: 'image/png',
        size: 1024,
        dataUrl: `data:image/png;base64,${'x'.repeat(50_000)}`,
      },
    ],
  }
}

describe('chat store persistence compaction', () => {
  it('keeps the active conversation while pruning old conversations and messages', () => {
    const conversations = [
      makeConversation('old-active', 1),
      makeConversation('recent-1', 5),
      makeConversation('recent-2', 4),
      makeConversation('recent-3', 3),
    ]
    const messages: Record<string, Message[]> = {
      'old-active': [
        makeMessage('old-1'),
        makeMessage('old-2', 'a'.repeat(100)),
        { ...makeMessage('old-3'), feedback: 'up' },
      ],
      'recent-1': [makeMessage('recent-1')],
      'recent-2': [makeMessage('recent-2')],
      'recent-3': [makeMessage('recent-3')],
    }

    const compacted = compactChatSnapshot(
      { conversations, messages, activeConversationId: 'old-active' },
      { maxConversations: 3, maxMessagesPerConversation: 2, maxMessageCharacters: 40 }
    )

    expect(compacted.activeConversationId).toBe('old-active')
    expect(compacted.conversations).toHaveLength(3)
    expect(compacted.conversations.map((conversation) => conversation.id)).toContain('old-active')
    expect(compacted.conversations.map((conversation) => conversation.id)).not.toContain('recent-3')

    const activeMessages = compacted.messages['old-active'] ?? []
    expect(activeMessages).toHaveLength(2)
    expect(activeMessages[0]?.id).toBe('old-2')
    expect(activeMessages[0]?.content).toContain('[Message trimmed for local storage.]')
    expect(activeMessages[0]?.attachments).toBeUndefined()
    expect(activeMessages[1]?.feedback).toBe('up')
  })

  it('compacts serialized persisted values after a quota failure', () => {
    const originalValue = JSON.stringify({
      state: {
        conversations: [
          makeConversation('active', 1),
          makeConversation('newest', 3),
          makeConversation('middle', 2),
        ],
        messages: {
          active: [
            makeMessage('active-1', 'a'.repeat(20_000)),
            makeMessage('active-2', 'b'.repeat(20_000)),
          ],
          newest: [makeMessage('newest-1')],
          middle: [makeMessage('middle-1')],
        },
        activeConversationId: 'active',
      },
      version: 0,
    })

    const compactedValue = compactPersistedStorageValue(originalValue, {
      maxConversations: 1,
      maxMessagesPerConversation: 1,
      maxMessageCharacters: 200,
    })
    const compacted = JSON.parse(compactedValue) as {
      state: {
        conversations: Conversation[]
        messages: Record<string, Message[]>
        activeConversationId: string | null
      }
      version: number
    }

    expect(compactedValue.length).toBeLessThan(originalValue.length)
    expect(compacted.version).toBe(0)
    expect(compacted.state.activeConversationId).toBe('active')
    expect(compacted.state.conversations).toHaveLength(1)
    expect(compacted.state.messages.active).toHaveLength(1)
    expect(compacted.state.messages.active?.[0]?.attachments).toBeUndefined()
    expect(compacted.state.messages.active?.[0]?.content).toContain(
      '[Message trimmed for local storage.]'
    )
  })
})

describe('chat server snapshot merge', () => {
  it('updates server-backed conversations without interrupting active streams', () => {
    const localConversation = makeConversation('local', 1)
    const serverConversation = makeConversation('server', 10)
    const streamingMessage: Message = {
      id: 'assistant-streaming',
      role: 'assistant',
      content: 'partial',
      createdAt: 2,
      isStreaming: true,
    }
    const serverMessage: Message = {
      id: 'assistant-server',
      role: 'assistant',
      content: 'complete server answer',
      createdAt: 3,
    }

    const merged = mergeChatServerSnapshot(
      {
        conversations: [localConversation],
        messages: {
          local: [makeMessage('local-1')],
          server: [streamingMessage],
        },
      },
      {
        conversations: [serverConversation],
        messages: {
          server: [serverMessage],
        },
      }
    )

    expect(merged.conversations.map((conversation) => conversation.id)).toEqual(['server', 'local'])
    expect(merged.messages.local?.[0]?.id).toBe('local-1')
    expect(merged.messages.server).toEqual([streamingMessage])
  })

  it('removes conversations archived by another client', () => {
    const merged = mergeChatServerSnapshot(
      {
        conversations: [makeConversation('archived', 2), makeConversation('active', 1)],
        messages: {
          archived: [makeMessage('archived-1')],
          active: [makeMessage('active-1')],
        },
      },
      {
        conversations: [makeConversation('active', 3)],
        messages: {
          active: [makeMessage('active-2')],
        },
        archivedConversationIds: ['archived'],
      }
    )

    expect(merged.conversations.map((conversation) => conversation.id)).toEqual(['active'])
    expect(merged.messages.archived).toBeUndefined()
    expect(merged.messages.active?.[0]?.id).toBe('active-2')
  })
})
