'use client'

import { useAuth } from '@clerk/nextjs'
import posthog from 'posthog-js'
import { PostHogProvider as PHProvider, usePostHog } from 'posthog-js/react'
import { useEffect, type ReactNode } from 'react'

import { publicEnv } from '@/lib/env'
import { hasUsableEnvValue } from '@/lib/env-values'

const postHogKey = publicEnv.NEXT_PUBLIC_POSTHOG_KEY ?? ''

const isRealPostHogKey =
  postHogKey.startsWith('phc_') && hasUsableEnvValue(postHogKey) && postHogKey.length > 20

function isClerkActive() {
  const key = publicEnv.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  if (!key.startsWith('pk_test_') && !key.startsWith('pk_live_')) return false
  try {
    return atob(key.replace(/^pk_(test|live)_/, '')).includes('.')
  } catch {
    return false
  }
}

if (typeof window !== 'undefined' && isRealPostHogKey) {
  posthog.init(postHogKey, {
    api_host: publicEnv.NEXT_PUBLIC_POSTHOG_HOST,
    capture_pageview: false,
    capture_pageleave: true,
    persistence: 'localStorage',
  })
}

function PostHogIdentifier() {
  const auth = useAuth()
  const ph = usePostHog()

  useEffect(() => {
    if (!isRealPostHogKey) return
    if (auth.userId) {
      ph.identify(auth.userId)
    } else {
      ph.reset()
    }
  }, [auth.userId, ph])

  return null
}

export function PostHogProvider({ children }: { children: ReactNode }) {
  if (!isRealPostHogKey) {
    // No valid PostHog key — render children without analytics wrapper
    return <>{children}</>
  }

  return (
    <PHProvider client={posthog}>
      {isClerkActive() ? <PostHogIdentifier /> : null}
      {children}
    </PHProvider>
  )
}
