import { SignIn } from '@clerk/nextjs'
import Link from 'next/link'

export const metadata = { title: 'Sign in' }

function hasValidClerkKey() {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
  if (!key.startsWith('pk_test_') && !key.startsWith('pk_live_')) return false
  try {
    return atob(key.replace(/^pk_(test|live)_/, '')).includes('.')
  } catch {
    return false
  }
}

export default function SignInPage() {
  if (hasValidClerkKey()) {
    return (
      <div className="bg-background flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-bold">Welcome back</h1>
            <p className="text-muted-foreground mt-1 text-sm">Sign in to your Aion Mind account</p>
          </div>
          <SignIn fallbackRedirectUrl="/chat" path="/sign-in" routing="path" signUpUrl="/sign-up" />
        </div>
      </div>
    )
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Production requires real Clerk auth keys.')
  }

  // Development / placeholder mode
  return (
    <div className="bg-background flex min-h-screen items-center justify-center px-4">
      <div className="border-border bg-card w-full max-w-md rounded-xl border p-8 text-center">
        <div className="mb-4 text-4xl">🔑</div>
        <h1 className="mb-2 text-xl font-bold">Clerk not configured</h1>
        <p className="text-muted-foreground mb-6 text-sm">
          Auth is disabled in development mode. Add your Clerk keys to{' '}
          <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">.env.local</code> to
          enable sign-in.
        </p>
        <div className="space-y-3">
          <Link
            href="/chat"
            className="bg-primary text-primary-foreground inline-flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium transition-opacity hover:opacity-90"
          >
            Continue to app without auth →
          </Link>
          <Link
            href="/"
            className="border-border text-foreground hover:bg-muted inline-flex w-full items-center justify-center rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors"
          >
            Back to home
          </Link>
        </div>
      </div>
    </div>
  )
}
