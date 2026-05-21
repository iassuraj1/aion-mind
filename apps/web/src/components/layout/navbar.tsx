import { SignedIn, SignedOut, UserButton } from '@clerk/nextjs'
import Link from 'next/link'

import { cn } from '@/lib/utils'

// Clerk components (SignedIn/SignedOut) call auth() internally.
// Skip them when no real Clerk key is configured so the UI renders in dev.
function isClerkActive() {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
  if (!key.startsWith('pk_test_') && !key.startsWith('pk_live_')) return false
  try {
    return atob(key.replace(/^pk_(test|live)_/, '')).includes('.')
  } catch {
    return false
  }
}

function NavActions() {
  if (!isClerkActive()) {
    // Clerk not configured — send users directly to /chat (auth is bypassed in dev)
    return (
      <div className="flex items-center gap-3">
        <Link
          href="/chat"
          className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-sm font-medium transition-opacity hover:opacity-90"
        >
          Open app
        </Link>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3">
      <SignedOut>
        <Link
          href="/sign-in"
          className="text-muted-foreground hover:text-foreground text-sm transition-colors"
        >
          Sign in
        </Link>
        <Link
          href="/sign-up"
          className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-sm font-medium transition-opacity hover:opacity-90"
        >
          Get started
        </Link>
      </SignedOut>
      <SignedIn>
        <Link
          href="/chat"
          className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-sm font-medium transition-opacity hover:opacity-90"
        >
          Open app
        </Link>
        <UserButton afterSignOutUrl="/" />
      </SignedIn>
    </div>
  )
}

export function Navbar({ className }: { className?: string }) {
  return (
    <header
      className={cn(
        'border-border/40 bg-background/80 sticky top-0 z-50 w-full border-b backdrop-blur-md',
        className
      )}
    >
      <nav className="container flex h-14 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="from-primary to-primary/60 bg-gradient-to-r bg-clip-text text-transparent">
            Aion Mind
          </span>
        </Link>

        <div className="flex items-center gap-6">
          <div className="text-muted-foreground hidden items-center gap-6 text-sm md:flex">
            <Link href="/pricing" className="hover:text-foreground transition-colors">
              Pricing
            </Link>
            <Link href="/about" className="hover:text-foreground transition-colors">
              About
            </Link>
          </div>
          <NavActions />
        </div>
      </nav>
    </header>
  )
}
