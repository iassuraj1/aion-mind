import Link from 'next/link'

import { TIER_PRICES_USD } from '@aion-mind/shared'

export default function HomePage() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="relative flex min-h-[calc(100vh-56px)] flex-col items-center justify-center overflow-hidden px-4 py-24 text-center">
        {/* Gradient orbs */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="bg-primary/5 absolute left-1/2 top-1/4 h-[500px] w-[500px] -translate-x-1/2 rounded-full blur-3xl" />
          <div className="absolute left-1/3 top-1/2 h-[300px] w-[300px] rounded-full bg-blue-500/5 blur-3xl" />
        </div>

        <div className="relative z-10 max-w-4xl">
          <div className="border-border/50 bg-muted/50 text-muted-foreground mb-6 inline-flex items-center rounded-full border px-4 py-1.5 text-sm backdrop-blur-sm">
            ✦ Now in early access
          </div>

          <h1 className="mb-6 text-5xl font-bold tracking-tight sm:text-6xl lg:text-7xl">
            Aion Mind
            <br />
            <span className="text-gradient from-foreground/80 to-foreground/40 bg-gradient-to-r">
              One mind. Every model.
            </span>
          </h1>

          <p className="text-muted-foreground mx-auto mb-10 max-w-2xl text-lg sm:text-xl">
            The AI super-app that automatically routes your queries to the best model — Claude,
            GPT-4, Gemini, Copilot, and more — while remembering everything you care about.
          </p>

          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <Link
              href="/sign-up"
              className="bg-primary text-primary-foreground inline-flex h-12 items-center rounded-lg px-8 text-base font-medium shadow-lg transition-all hover:opacity-90 hover:shadow-xl active:scale-[0.98]"
            >
              Get started free
            </Link>
            <Link
              href="/pricing"
              className="border-border text-foreground hover:bg-muted inline-flex h-12 items-center rounded-lg border px-8 text-base font-medium transition-colors"
            >
              See pricing
            </Link>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="border-border/40 border-t py-24">
        <div className="container">
          <h2 className="mb-16 text-center text-3xl font-bold tracking-tight">
            Every AI model. One interface.
          </h2>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="border-border/50 bg-card hover:border-border rounded-xl border p-6 transition-colors"
              >
                <div className="mb-4 text-2xl">{feature.icon}</div>
                <h3 className="mb-2 font-semibold">{feature.title}</h3>
                <p className="text-muted-foreground text-sm">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="border-border/40 bg-muted/30 border-t py-24">
        <div className="container text-center">
          <h2 className="mb-4 text-3xl font-bold tracking-tight">Simple, transparent pricing</h2>
          <p className="text-muted-foreground mb-10">Start free. Upgrade when you need more.</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <span className="text-2xl font-bold">Free</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-2xl font-bold">${TIER_PRICES_USD.pro}/mo Pro</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-2xl font-bold">${TIER_PRICES_USD.studio}/mo Studio</span>
          </div>
          <Link
            href="/pricing"
            className="text-muted-foreground mt-8 inline-block text-sm underline-offset-4 hover:underline"
          >
            See full pricing →
          </Link>
        </div>
      </section>
    </div>
  )
}

const FEATURES = [
  {
    icon: '🧠',
    title: 'Best For You routing',
    description:
      'Aion automatically picks the right model for each task — reasoning, creativity, speed, research. No manual switching.',
  },
  {
    icon: '✨',
    title: 'Prompt enhancement',
    description:
      'Your prompts are quietly improved before they reach the AI, giving you better answers without extra effort.',
  },
  {
    icon: '🗂️',
    title: 'Cross-model memory',
    description:
      'Aion remembers your preferences, projects, and context across every session and every model.',
  },
  {
    icon: '🎨',
    title: 'Image Studio',
    description:
      'Generate, edit, and upscale images with FLUX and DALL-E from the same workspace as your conversations.',
  },
  {
    icon: '📚',
    title: 'Research & Notebook',
    description:
      'Upload PDFs, websites, and audio. Ask questions. Get cited, grounded answers you can export.',
  },
  {
    icon: '💰',
    title: 'Credit-based billing',
    description:
      'Pay only for what you use. Credits work across all providers — no provider-by-provider subscriptions.',
  },
]
