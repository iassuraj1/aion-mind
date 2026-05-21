import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { type NextFetchEvent, type NextRequest, NextResponse } from 'next/server'

const isPublicRoute = createRouteMatcher([
  '/',
  '/pricing',
  '/about',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/health',
  '/api/webhooks(.*)',
])

// Use real Clerk middleware only when a valid publishable key is configured.
// A valid key is base64url-encoded after the pk_test_/pk_live_ prefix and
// decodes to a Clerk instance URL (contains a dot).
function hasValidClerkKey(): boolean {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
  if (!key.startsWith('pk_test_') && !key.startsWith('pk_live_')) return false
  try {
    const decoded = atob(key.replace(/^pk_(test|live)_/, ''))
    return decoded.includes('.')
  } catch {
    return false
  }
}

const clerkMiddlewareFn = clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect()
  }
})

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  if (!hasValidClerkKey()) {
    // No real Clerk key — pass all requests through so the UI is visible
    if (process.env.NODE_ENV === 'production') {
      return new NextResponse('Production requires real Clerk auth keys.', { status: 500 })
    }
    return NextResponse.next()
  }
  return clerkMiddlewareFn(req, event)
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
