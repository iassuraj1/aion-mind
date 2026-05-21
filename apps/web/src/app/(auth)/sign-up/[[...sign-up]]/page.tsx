import { SignUp } from '@clerk/nextjs'
import Link from 'next/link'

export const metadata = { title: 'Create account' }

function hasValidClerkKey() {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
  if (!key.startsWith('pk_test_') && !key.startsWith('pk_live_')) return false
  try {
    return atob(key.replace(/^pk_(test|live)_/, '')).includes('.')
  } catch {
    return false
  }
}

export default function SignUpPage() {
  // In production with a real Clerk key — show Clerk's hosted sign-up UI
  if (hasValidClerkKey()) {
    return (
      <div className="bg-background flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-bold">Create your account</h1>
            <p className="text-muted-foreground mt-1 text-sm">Start with Aion Mind for free</p>
          </div>
          <SignUp fallbackRedirectUrl="/chat" path="/sign-up" routing="path" signInUrl="/sign-in" />
        </div>
      </div>
    )
  }

  // Development / placeholder mode — Clerk not yet configured
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Production requires real Clerk auth keys.')
  }

  return (
    <div className="bg-background flex min-h-screen items-center justify-center px-4">
      <div className="border-border bg-card w-full max-w-md rounded-xl border p-8 text-center">
        <div className="mb-4 text-4xl">🔑</div>
        <h1 className="mb-2 text-xl font-bold">Clerk not configured</h1>
        <p className="text-muted-foreground mb-6 text-sm">
          Auth is disabled in development mode. Add your{' '}
          <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
            NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
          </code>{' '}
          to <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">.env.local</code> to
          enable sign-up.
        </p>
        <div className="border-border bg-muted/30 text-muted-foreground mb-6 rounded-lg border p-4 text-left text-xs">
          <p className="text-foreground mb-1 font-semibold">Quick setup (2 min):</p>
          <ol className="list-inside list-decimal space-y-1">
            <li>
              Go to{' '}
              <a
                href="https://dashboard.clerk.com"
                className="text-primary underline-offset-2 hover:underline"
                target="_blank"
                rel="noreferrer"
              >
                dashboard.clerk.com
              </a>
            </li>
            <li>Create a free app → API Keys</li>
            <li>Copy the Publishable key into .env.local</li>
            <li>Restart the dev server</li>
          </ol>
        </div>
        <Link
          href="/chat"
          className="bg-primary text-primary-foreground inline-flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium transition-opacity hover:opacity-90"
        >
          Continue to app without auth →
        </Link>
      </div>
    </div>
  )
}
