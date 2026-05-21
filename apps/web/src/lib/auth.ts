import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'

function hasValidClerkKey(): boolean {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
  if (!key.startsWith('pk_test_') && !key.startsWith('pk_live_')) return false
  try {
    return Buffer.from(key.replace(/^pk_(test|live)_/, ''), 'base64url')
      .toString('utf8')
      .includes('.')
  } catch {
    return false
  }
}

export async function getCurrentUserId(): Promise<string | null> {
  if (!hasValidClerkKey()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Production requires real Clerk auth keys.')
    }
    return null
  }
  const { userId } = await auth()
  return userId
}

export async function requireAuth(): Promise<string> {
  if (!hasValidClerkKey()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Production requires real Clerk auth keys.')
    }
    return 'dev-user'
  }
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  return userId
}

export async function getAuthUser() {
  if (!hasValidClerkKey()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Production requires real Clerk auth keys.')
    }
    return null
  }
  const user = await currentUser()
  if (!user) return null
  return {
    id: user.id,
    email: user.emailAddresses[0]?.emailAddress ?? '',
    displayName: user.fullName ?? user.username ?? null,
    imageUrl: user.imageUrl,
  }
}
