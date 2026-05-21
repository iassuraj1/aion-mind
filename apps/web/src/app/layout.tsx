import { ClerkProvider } from '@clerk/nextjs'
import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import type { ReactNode } from 'react'

import { TitleBar } from '@/components/layout/titlebar'
import { PostHogProvider } from '@/components/providers/posthog-provider'
import { QueryProvider } from '@/components/providers/query-provider'

import './globals.css'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })

export const metadata: Metadata = {
  title: { default: 'Aion Mind', template: '%s | Aion Mind' },
  description:
    'One mind. Every model. The AI super-app that routes to the best model for every task.',
  keywords: ['AI', 'ChatGPT', 'Claude', 'Gemini', 'Copilot', 'AI assistant', 'LLM'],
  openGraph: { type: 'website', siteName: 'Aion Mind' },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
  ],
}

function hasValidClerkKey() {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
  if (!key.startsWith('pk_test_') && !key.startsWith('pk_live_')) return false
  try {
    return atob(key.replace(/^pk_(test|live)_/, '')).includes('.')
  } catch {
    return false
  }
}

function shouldBypassClerk() {
  if (hasValidClerkKey()) return false
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Production requires a real NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.')
  }
  return true
}

function Providers({ children }: { children: ReactNode }) {
  return (
    <PostHogProvider>
      <QueryProvider>{children}</QueryProvider>
    </PostHogProvider>
  )
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const shell = (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} bg-background flex min-h-screen flex-col font-sans antialiased`}
      >
        {/* TitleBar renders only inside Electron (frameless window) */}
        <TitleBar />
        <Providers>{children}</Providers>
      </body>
    </html>
  )

  if (shouldBypassClerk()) return shell
  return <ClerkProvider>{shell}</ClerkProvider>
}
