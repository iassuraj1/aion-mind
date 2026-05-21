'use client'

import { useCallback, useEffect, useRef } from 'react'

import { useChatStore, type ChatServerSnapshot } from '@/stores/chat-store'

interface ConversationsSnapshot extends ChatServerSnapshot {
  synced: boolean
  error?: string
}

const SYNC_THROTTLE_MS = 3000
const BACKGROUND_SYNC_MS = 15000

export function ChatPersistenceSync() {
  const mergeServerSnapshot = useChatStore((state) => state.mergeServerSnapshot)
  const setSyncState = useChatStore((state) => state.setSyncState)
  const lastSyncRef = useRef(0)
  const inFlightRef = useRef(false)

  const sync = useCallback(
    async (options: { force?: boolean } = {}) => {
      const now = Date.now()
      if (inFlightRef.current) return
      if (!options.force && now - lastSyncRef.current < SYNC_THROTTLE_MS) return

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncState({ status: 'offline', error: 'Device is offline.' })
        return
      }

      lastSyncRef.current = now
      inFlightRef.current = true
      setSyncState({ status: 'syncing', error: null })

      try {
        const response = await fetch('/api/conversations', {
          method: 'GET',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        })
        if (!response.ok) {
          throw new Error(`Conversation sync failed with ${response.status}`)
        }

        const snapshot = (await response.json()) as ConversationsSnapshot
        if (!snapshot.synced) {
          setSyncState({
            status: 'offline',
            error: snapshot.error ?? 'Supabase sync is unavailable.',
          })
          return
        }

        mergeServerSnapshot(snapshot)
        setSyncState({ status: 'synced', lastSyncedAt: Date.now(), error: null })
      } catch (error) {
        // Local chat history still works when Supabase sync is unavailable.
        setSyncState({
          status: 'error',
          error: error instanceof Error ? error.message : 'Conversation sync failed.',
        })
      } finally {
        inFlightRef.current = false
      }
    },
    [mergeServerSnapshot, setSyncState]
  )

  useEffect(() => {
    void sync({ force: true })

    function handleFocus() {
      void sync()
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void sync()
      }
    }

    function handleChatSync() {
      void sync({ force: true })
    }

    function handleOnline() {
      void sync({ force: true })
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sync()
      }
    }, BACKGROUND_SYNC_MS)

    window.addEventListener('focus', handleFocus)
    window.addEventListener('online', handleOnline)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('aion:chat-sync', handleChatSync)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('online', handleOnline)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('aion:chat-sync', handleChatSync)
    }
  }, [sync])

  return null
}
