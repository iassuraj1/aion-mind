'use client'

import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  PenSquare,
  RefreshCw,
  Search,
  Settings,
  Trash2,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { cn } from '@/lib/utils'
import { useChatStore, type ChatSyncStatus, type Conversation } from '@/stores/chat-store'

export function ConversationSidebar() {
  const router = useRouter()
  const [open, setOpen] = useState(true)
  const [search, setSearch] = useState('')

  const { conversations, activeConversationId, syncStatus, lastSyncedAt, syncError } = useChatStore(
    useShallow((s) => ({
      conversations: s.conversations,
      activeConversationId: s.activeConversationId,
      syncStatus: s.syncStatus,
      lastSyncedAt: s.lastSyncedAt,
      syncError: s.syncError,
    }))
  )
  const createConversation = useChatStore((s) => s.createConversation)
  const deleteConversation = useChatStore((s) => s.deleteConversation)
  const setActiveConversation = useChatStore((s) => s.setActiveConversation)

  const filtered = conversations.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()))

  function handleNew() {
    const id = createConversation()
    router.push(`/chat/${id}`)
  }

  function handleSelect(id: string) {
    setActiveConversation(id)
    router.push(`/chat/${id}`)
  }

  function handleRefresh() {
    window.dispatchEvent(new Event('aion:chat-sync'))
  }

  async function handleDelete(id: string) {
    const remainingConversations = conversations.filter((conversation) => conversation.id !== id)

    deleteConversation(id)
    if (activeConversationId === id) {
      const nextConversationId = remainingConversations[0]?.id
      router.push(nextConversationId ? `/chat/${nextConversationId}` : '/chat')
    }

    try {
      const response = await fetch(`/api/conversations?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (!response.ok) {
        throw new Error(`Delete failed with ${response.status}`)
      }
    } catch (error) {
      console.warn('[ConversationSidebar] failed to delete conversation from Supabase:', error)
    } finally {
      window.dispatchEvent(new Event('aion:chat-sync'))
    }
  }

  const syncLabel = getSyncLabel(syncStatus, lastSyncedAt)
  const syncTitle = getSyncTitle(syncStatus, lastSyncedAt, syncError)

  return (
    <div className="relative flex h-full shrink-0">
      {/* ── Sidebar panel ── */}
      <aside
        className={cn(
          'border-border/50 bg-background/60 flex h-full min-h-0 flex-col overflow-hidden border-r transition-all duration-200',
          open ? 'w-64' : 'w-0 border-r-0'
        )}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between px-4 py-3">
          <span className="text-foreground/80 text-sm font-semibold">Conversations</span>
          <button
            onClick={handleNew}
            className="text-muted-foreground hover:bg-muted hover:text-foreground flex h-7 w-7 items-center justify-center rounded-md transition-colors"
            title="New conversation"
          >
            <PenSquare className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="shrink-0 px-3 pb-2">
          <div className="border-border/50 bg-muted/40 flex items-center gap-2 rounded-lg border px-3 py-1.5">
            <Search className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations..."
              className="text-foreground placeholder:text-muted-foreground/60 min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
            />
          </div>
        </div>

        {/* New chat button */}
        <div className="shrink-0 px-3 pb-2">
          <button
            onClick={handleNew}
            className="border-border/50 text-muted-foreground hover:border-border hover:bg-muted/40 hover:text-foreground flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-xs transition-colors"
          >
            <PenSquare className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">New conversation</span>
          </button>
        </div>

        {/* Conversation list — scrollable, takes remaining space */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <MessageSquare className="text-muted-foreground/30 h-8 w-8" />
              <p className="text-muted-foreground/60 text-xs">
                {search ? 'No results found' : 'No conversations yet'}
              </p>
            </div>
          ) : (
            filtered.map((conv) => (
              <ConversationItem
                key={conv.id}
                conv={conv}
                isActive={conv.id === activeConversationId}
                onSelect={() => handleSelect(conv.id)}
                onDelete={() => void handleDelete(conv.id)}
              />
            ))
          )}
        </div>

        {/* Footer — Settings */}
        <div className="border-border/40 shrink-0 border-t p-3">
          <div
            className="text-muted-foreground mb-1.5 flex items-center justify-between rounded-lg px-3 py-2 text-[11px]"
            title={syncTitle}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn('h-1.5 w-1.5 shrink-0 rounded-full', getSyncDotClass(syncStatus))}
              />
              <span className="truncate">{syncLabel}</span>
            </div>
            <button
              onClick={handleRefresh}
              className="hover:bg-muted hover:text-foreground flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-wait disabled:opacity-60"
              disabled={syncStatus === 'syncing'}
              title="Refresh conversations"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', syncStatus === 'syncing' && 'animate-spin')}
              />
            </button>
          </div>
          <button
            onClick={() => router.push('/settings')}
            className="text-muted-foreground hover:bg-muted/50 hover:text-foreground flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs transition-colors"
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Settings</span>
          </button>
        </div>
      </aside>

      {/* ── Toggle tab — always visible ── */}
      <button
        onClick={() => setOpen((v) => !v)}
        title={open ? 'Collapse sidebar' : 'Expand sidebar'}
        className={cn(
          'absolute top-1/2 z-20 flex h-6 w-5 -translate-y-1/2 items-center justify-center',
          'border-border/50 bg-background/90 text-muted-foreground rounded-r-md border border-l-0',
          'hover:bg-muted hover:text-foreground shadow-sm transition-all',
          open ? 'left-64' : 'left-0'
        )}
      >
        {open ? <ChevronLeft className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>
    </div>
  )
}

function formatSyncAge(lastSyncedAt: number | null) {
  if (!lastSyncedAt) return null

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - lastSyncedAt) / 1000))
  if (elapsedSeconds < 60) return 'just now'

  const elapsedMinutes = Math.floor(elapsedSeconds / 60)
  if (elapsedMinutes < 60) return `${elapsedMinutes}m ago`

  return new Date(lastSyncedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getSyncLabel(status: ChatSyncStatus, lastSyncedAt: number | null) {
  if (status === 'syncing') return 'Syncing'
  if (status === 'offline') return 'Local only'
  if (status === 'error') return 'Sync issue'
  if (status === 'synced') {
    const age = formatSyncAge(lastSyncedAt)
    return age ? `Synced ${age}` : 'Synced'
  }
  return 'Sync ready'
}

function getSyncTitle(
  status: ChatSyncStatus,
  lastSyncedAt: number | null,
  syncError: string | null
) {
  if (syncError) return syncError
  if (status === 'synced' && lastSyncedAt) {
    return `Last synced ${new Date(lastSyncedAt).toLocaleString()}`
  }
  if (status === 'offline') return 'Conversation sync is unavailable.'
  return 'Conversation sync'
}

function getSyncDotClass(status: ChatSyncStatus) {
  if (status === 'syncing') return 'bg-blue-400'
  if (status === 'synced') return 'bg-emerald-400'
  if (status === 'offline') return 'bg-muted-foreground/50'
  if (status === 'error') return 'bg-amber-400'
  return 'bg-muted-foreground/30'
}

function ConversationItem({
  conv,
  isActive,
  onSelect,
  onDelete,
}: {
  conv: Conversation
  isActive: boolean
  onSelect: () => void
  onDelete: () => void
}) {
  return (
    <div
      className={cn(
        'group relative mb-0.5 flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 transition-colors',
        isActive
          ? 'bg-primary/10 text-foreground'
          : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
      )}
      onClick={onSelect}
    >
      <MessageSquare className="h-3.5 w-3.5 shrink-0" />
      {/* min-w-0 is required for truncate to work inside a flex child */}
      <span className="min-w-0 flex-1 truncate text-xs">{conv.title}</span>

      <button
        className="text-muted-foreground/60 hover:text-destructive hidden h-5 w-5 shrink-0 items-center justify-center rounded group-hover:flex"
        onClick={(e) => {
          e.stopPropagation()
          onDelete()
        }}
        title="Delete conversation"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  )
}
