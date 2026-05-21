'use client'

import { create } from 'zustand'
import {
  createJSONStorage,
  persist,
  type StateStorage,
  type StorageValue,
} from 'zustand/middleware'

export type MessageFeedback = 'up' | 'down'

export interface MessageAttachment {
  id: string
  name: string
  type: string
  size: number
  dataUrl: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  attachments?: MessageAttachment[]
  createdAt: number
  isStreaming?: boolean
  feedback?: MessageFeedback
}

export interface Conversation {
  id: string
  title: string
  createdAt: number
  updatedAt: number
}

export type ChatSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

export interface ChatServerSnapshot {
  conversations: Conversation[]
  messages: Record<string, Message[]>
  archivedConversationIds?: string[]
}

interface ChatStore {
  conversations: Conversation[]
  activeConversationId: string | null
  messages: Record<string, Message[]>
  isStreaming: boolean
  hasHydrated: boolean
  syncStatus: ChatSyncStatus
  lastSyncedAt: number | null
  syncError: string | null

  // Actions
  createConversation: () => string
  ensureConversation: (conversation: Conversation) => void
  setActiveConversation: (id: string | null) => void
  deleteConversation: (id: string) => void
  renameConversation: (id: string, title: string) => void
  mergeServerSnapshot: (snapshot: ChatServerSnapshot) => void
  setSyncState: (state: {
    status: ChatSyncStatus
    lastSyncedAt?: number | null
    error?: string | null
  }) => void
  addMessage: (conversationId: string, message: Message) => void
  appendStreamDelta: (conversationId: string, messageId: string, delta: string) => void
  finalizeStream: (conversationId: string, messageId: string) => void
  setMessageFeedback: (conversationId: string, messageId: string, feedback: MessageFeedback) => void
  setStreaming: (value: boolean) => void
  setHasHydrated: (value: boolean) => void
  getMessages: (conversationId: string) => Message[]
}

type ChatPersistenceSnapshot = Pick<
  ChatStore,
  'conversations' | 'messages' | 'activeConversationId'
>

interface ChatPersistenceLimits {
  maxConversations: number
  maxMessagesPerConversation: number
  maxMessageCharacters: number
}

const CHAT_STORAGE_KEY = 'aion-chat'
const MESSAGE_TRIM_SUFFIX = '\n\n[Message trimmed for local storage.]'

const DEFAULT_CHAT_PERSISTENCE_LIMITS: ChatPersistenceLimits = {
  maxConversations: 30,
  maxMessagesPerConversation: 80,
  maxMessageCharacters: 24_000,
}

const EMERGENCY_CHAT_PERSISTENCE_LIMITS: ChatPersistenceLimits = {
  maxConversations: 10,
  maxMessagesPerConversation: 40,
  maxMessageCharacters: 8_000,
}

let warnedAboutCompactedChatStorage = false
let warnedAboutDisabledChatStorage = false

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).slice(2, 11)
}

function truncateMessageContent(content: string, maxCharacters: number) {
  if (content.length <= maxCharacters) return content

  const availableCharacters = Math.max(0, maxCharacters - MESSAGE_TRIM_SUFFIX.length)
  return `${content.slice(0, availableCharacters)}${MESSAGE_TRIM_SUFFIX}`
}

function toPersistedMessage(message: Message, limits: ChatPersistenceLimits): Message {
  const persistedMessage: Message = {
    id: message.id,
    role: message.role,
    content: truncateMessageContent(message.content, limits.maxMessageCharacters),
    createdAt: message.createdAt,
  }

  if (message.feedback !== undefined) {
    persistedMessage.feedback = message.feedback
  }

  return persistedMessage
}

function selectPersistedConversations(
  conversations: Conversation[],
  activeConversationId: string | null,
  limits: ChatPersistenceLimits
) {
  const sortedConversations = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)
  const selectedConversations = new Map<string, Conversation>()

  for (const conversation of sortedConversations) {
    if (selectedConversations.size >= limits.maxConversations) break
    selectedConversations.set(conversation.id, conversation)
  }

  if (activeConversationId !== null && !selectedConversations.has(activeConversationId)) {
    const activeConversation = conversations.find(
      (conversation) => conversation.id === activeConversationId
    )
    const oldestSelectedConversation = [...selectedConversations.values()].sort(
      (a, b) => a.updatedAt - b.updatedAt
    )[0]

    if (activeConversation) {
      if (
        oldestSelectedConversation !== undefined &&
        selectedConversations.size >= limits.maxConversations
      ) {
        selectedConversations.delete(oldestSelectedConversation.id)
      }
      selectedConversations.set(activeConversation.id, activeConversation)
    }
  }

  return [...selectedConversations.values()].sort((a, b) => b.updatedAt - a.updatedAt)
}

export function compactChatSnapshot(
  snapshot: ChatPersistenceSnapshot,
  limits: ChatPersistenceLimits = DEFAULT_CHAT_PERSISTENCE_LIMITS
): ChatPersistenceSnapshot {
  const conversations = selectPersistedConversations(
    snapshot.conversations,
    snapshot.activeConversationId,
    limits
  )
  const conversationIds = new Set(conversations.map((conversation) => conversation.id))
  const messages: Record<string, Message[]> = {}

  for (const conversationId of conversationIds) {
    messages[conversationId] = (snapshot.messages[conversationId] ?? [])
      .slice(-limits.maxMessagesPerConversation)
      .map((message) => toPersistedMessage(message, limits))
  }

  const activeConversationId =
    snapshot.activeConversationId !== null && conversationIds.has(snapshot.activeConversationId)
      ? snapshot.activeConversationId
      : (conversations[0]?.id ?? null)

  return {
    conversations,
    messages,
    activeConversationId,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isConversation(value: unknown): value is Conversation {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.createdAt === 'number' &&
    typeof value.updatedAt === 'number'
  )
}

function isMessageFeedback(value: unknown): value is MessageFeedback {
  return value === 'up' || value === 'down'
}

function isMessage(value: unknown): value is Message {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    (value.role === 'user' || value.role === 'assistant') &&
    typeof value.content === 'string' &&
    typeof value.createdAt === 'number' &&
    (value.feedback === undefined || isMessageFeedback(value.feedback))
  )
}

function compactUnknownChatSnapshot(
  value: unknown,
  limits: ChatPersistenceLimits = DEFAULT_CHAT_PERSISTENCE_LIMITS
) {
  if (!isRecord(value)) {
    return compactChatSnapshot(
      { conversations: [], messages: {}, activeConversationId: null },
      limits
    )
  }

  const rawMessages = isRecord(value.messages) ? value.messages : {}
  const messages: Record<string, Message[]> = {}

  for (const [conversationId, conversationMessages] of Object.entries(rawMessages)) {
    if (Array.isArray(conversationMessages)) {
      messages[conversationId] = conversationMessages.filter(isMessage)
    }
  }

  return compactChatSnapshot(
    {
      conversations: Array.isArray(value.conversations)
        ? value.conversations.filter(isConversation)
        : [],
      messages,
      activeConversationId:
        typeof value.activeConversationId === 'string' ? value.activeConversationId : null,
    },
    limits
  )
}

export function mergeChatServerSnapshot(
  state: ChatServerSnapshot,
  snapshot: ChatServerSnapshot
): ChatServerSnapshot {
  const archivedConversationIds = new Set(snapshot.archivedConversationIds ?? [])
  const conversationsById = new Map<string, Conversation>()
  for (const conversation of state.conversations) {
    if (archivedConversationIds.has(conversation.id)) continue
    conversationsById.set(conversation.id, conversation)
  }
  for (const conversation of snapshot.conversations) {
    if (archivedConversationIds.has(conversation.id)) continue
    conversationsById.set(conversation.id, conversation)
  }

  const serverConversationIds = new Set(
    snapshot.conversations.map((conversation) => conversation.id)
  )
  const mergedMessages: Record<string, Message[]> = {}

  for (const [conversationId, localMessages] of Object.entries(state.messages)) {
    if (archivedConversationIds.has(conversationId)) continue
    if (serverConversationIds.has(conversationId) || localMessages.length > 0) {
      mergedMessages[conversationId] = localMessages
    }
  }

  for (const [conversationId, serverMessages] of Object.entries(snapshot.messages)) {
    if (archivedConversationIds.has(conversationId)) continue
    const localMessages = mergedMessages[conversationId] ?? []
    const hasActiveStream = localMessages.some((message) => message.isStreaming)
    const serverHasMessages = serverMessages.length > 0
    if (!hasActiveStream && (serverHasMessages || localMessages.length === 0)) {
      mergedMessages[conversationId] = serverMessages
    }
  }

  return {
    conversations: Array.from(conversationsById.values()).sort((a, b) => b.updatedAt - a.updatedAt),
    messages: mergedMessages,
  }
}

export function compactPersistedStorageValue(
  value: string,
  limits: ChatPersistenceLimits = EMERGENCY_CHAT_PERSISTENCE_LIMITS
) {
  try {
    const storageValue = JSON.parse(value) as Partial<StorageValue<unknown>>
    const compactedValue: StorageValue<ChatPersistenceSnapshot> = {
      state: compactUnknownChatSnapshot(storageValue.state, limits),
      ...(typeof storageValue.version === 'number' ? { version: storageValue.version } : {}),
    }

    return JSON.stringify(compactedValue)
  } catch {
    return value
  }
}

function isQuotaExceededError(error: unknown) {
  return (
    error instanceof Error &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  )
}

function warnChatStorageCompacted() {
  if (warnedAboutCompactedChatStorage) return
  warnedAboutCompactedChatStorage = true
  console.warn(
    'Aion chat history exceeded browser storage quota. Saved a compact local copy instead.'
  )
}

function warnChatStorageDisabled(error: unknown) {
  if (warnedAboutDisabledChatStorage) return
  warnedAboutDisabledChatStorage = true
  console.warn('Aion chat history could not be saved locally.', error)
}

function createQuotaSafeLocalStorage(): StateStorage {
  if (typeof window === 'undefined') {
    throw new Error('localStorage is not available during SSR')
  }

  return {
    getItem: (name) => window.localStorage.getItem(name),
    setItem: (name, value) => {
      try {
        window.localStorage.setItem(name, value)
        return
      } catch (error) {
        if (!isQuotaExceededError(error)) {
          warnChatStorageDisabled(error)
          return
        }

        if (name === CHAT_STORAGE_KEY) {
          try {
            window.localStorage.removeItem(name)
            window.localStorage.setItem(name, compactPersistedStorageValue(value))
            warnChatStorageCompacted()
            return
          } catch (retryError) {
            warnChatStorageDisabled(retryError)
            return
          }
        }

        warnChatStorageDisabled(error)
      }
    },
    removeItem: (name) => window.localStorage.removeItem(name),
  }
}

export const useChatStore = create<ChatStore>()(
  persist<ChatStore, [], [], ChatPersistenceSnapshot>(
    (set, get) => ({
      conversations: [],
      activeConversationId: null,
      messages: {},
      isStreaming: false,
      hasHydrated: false,
      syncStatus: 'idle',
      lastSyncedAt: null,
      syncError: null,

      createConversation: () => {
        const id = generateId()
        const now = Date.now()
        set((s) => ({
          conversations: [
            { id, title: 'New conversation', createdAt: now, updatedAt: now },
            ...s.conversations,
          ],
          activeConversationId: id,
          messages: { ...s.messages, [id]: [] },
        }))
        return id
      },

      ensureConversation: (conversation) =>
        set((s) => {
          if (s.conversations.some((existing) => existing.id === conversation.id)) {
            return {
              activeConversationId: conversation.id,
            }
          }

          return {
            activeConversationId: conversation.id,
            conversations: [conversation, ...s.conversations].sort(
              (a, b) => b.updatedAt - a.updatedAt
            ),
            messages: {
              ...s.messages,
              [conversation.id]: s.messages[conversation.id] ?? [],
            },
          }
        }),

      setActiveConversation: (id) => set({ activeConversationId: id }),

      deleteConversation: (id) =>
        set((s) => {
          const convs = s.conversations.filter((c) => c.id !== id)
          const msgs = { ...s.messages }
          delete msgs[id]
          return {
            conversations: convs,
            messages: msgs,
            activeConversationId:
              s.activeConversationId === id ? (convs[0]?.id ?? null) : s.activeConversationId,
          }
        }),

      renameConversation: (id, title) =>
        set((s) => ({
          conversations: s.conversations.map((c) => (c.id === id ? { ...c, title } : c)),
        })),

      mergeServerSnapshot: (snapshot) =>
        set((s) =>
          mergeChatServerSnapshot(
            {
              conversations: s.conversations,
              messages: s.messages,
            },
            snapshot
          )
        ),

      setSyncState: (syncState) =>
        set((s) => ({
          syncStatus: syncState.status,
          lastSyncedAt:
            'lastSyncedAt' in syncState ? (syncState.lastSyncedAt ?? null) : s.lastSyncedAt,
          syncError: 'error' in syncState ? (syncState.error ?? null) : s.syncError,
        })),

      addMessage: (conversationId, message) =>
        set((s) => {
          const msgs = s.messages[conversationId] ?? []
          const now = Date.now()
          const isKnownConversation = s.conversations.some((c) => c.id === conversationId)
          const fallbackConversation: Conversation = {
            id: conversationId,
            title:
              message.role === 'user' && message.content
                ? message.content.slice(0, 50)
                : 'New conversation',
            createdAt: now,
            updatedAt: now,
          }
          // Auto-title from first user message
          const convs = (
            isKnownConversation ? s.conversations : [fallbackConversation, ...s.conversations]
          ).map((c) => {
            if (c.id !== conversationId) return c
            const isFirst = msgs.filter((m) => m.role === 'user').length === 0
            return {
              ...c,
              title: isFirst && message.role === 'user' ? message.content.slice(0, 50) : c.title,
              updatedAt: now,
            }
          })
          return {
            conversations: convs,
            messages: { ...s.messages, [conversationId]: [...msgs, message] },
          }
        }),

      appendStreamDelta: (conversationId, messageId, delta) =>
        set((s) => ({
          messages: {
            ...s.messages,
            [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
              m.id === messageId ? { ...m, content: m.content + delta } : m
            ),
          },
        })),

      finalizeStream: (conversationId, messageId) =>
        set((s) => ({
          isStreaming: false,
          messages: {
            ...s.messages,
            [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
              m.id === messageId ? { ...m, isStreaming: false } : m
            ),
          },
        })),

      setMessageFeedback: (conversationId, messageId, feedback) =>
        set((s) => ({
          messages: {
            ...s.messages,
            [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
              m.id === messageId ? { ...m, feedback } : m
            ),
          },
        })),

      setStreaming: (value) => set({ isStreaming: value }),

      setHasHydrated: (value) => set({ hasHydrated: value }),

      getMessages: (conversationId) => get().messages[conversationId] ?? [],
    }),
    {
      name: CHAT_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage<ChatPersistenceSnapshot>(() => createQuotaSafeLocalStorage()),
      migrate: (persistedState) => compactUnknownChatSnapshot(persistedState),
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...compactUnknownChatSnapshot(persistedState),
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
      partialize: compactChatSnapshot,
    }
  )
)
