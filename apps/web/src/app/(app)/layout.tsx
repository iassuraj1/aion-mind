import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { ConversationSidebar } from '@/components/chat/conversation-sidebar'
import { ChatPersistenceSync } from '@/components/chat/chat-persistence-sync'

function hasValidClerkKey() {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
  if (!key.startsWith('pk_test_') && !key.startsWith('pk_live_')) return false
  try {
    return atob(key.replace(/^pk_(test|live)_/, '')).includes('.')
  } catch {
    return false
  }
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!hasValidClerkKey() && process.env.NODE_ENV === 'production') {
    throw new Error('Production requires real Clerk auth keys.')
  }

  if (hasValidClerkKey()) {
    const { userId } = await auth()
    if (!userId) redirect('/sign-in')
  }

  return (
    <div className="flex overflow-hidden" style={{ height: '100dvh' }}>
      <ChatPersistenceSync />
      <ConversationSidebar />
      <main className="bg-background flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
    </div>
  )
}
