import Link from 'next/link'

import { TIER_CREDITS, TIER_PRICES_USD } from '@aion-mind/shared'

import { formatCredits } from '@/lib/utils'

export const metadata = { title: 'Pricing' }

const PLANS = [
  {
    id: 'free' as const,
    name: 'Free',
    description: 'Try Aion Mind with no commitment.',
    features: [
      'Access to Fast mode (Llama 3)',
      '10 messages per day',
      'Conversation history (7 days)',
      'Community support',
    ],
    cta: 'Start for free',
    ctaHref: '/sign-up',
    highlighted: false,
  },
  {
    id: 'pro' as const,
    name: 'Pro',
    description: 'For individuals who use AI daily.',
    features: [
      `${formatCredits(TIER_CREDITS.pro)} credits / month`,
      'All modes: Reasoning, Creative, Coding, Research',
      'Best For You auto-routing',
      'Memory across sessions',
      'Image generation',
      'File uploads (PDF, images)',
      'Priority support',
    ],
    cta: 'Start Pro',
    ctaHref: '/sign-up?plan=pro',
    highlighted: true,
  },
  {
    id: 'studio' as const,
    name: 'Studio',
    description: 'For power users and small teams.',
    features: [
      `${formatCredits(TIER_CREDITS.studio)} credits / month`,
      'Everything in Pro',
      'Podcast mode (ElevenLabs voice)',
      'Larger file uploads',
      'API access',
      'Usage analytics',
      'Dedicated support',
    ],
    cta: 'Start Studio',
    ctaHref: '/sign-up?plan=studio',
    highlighted: false,
  },
]

export default function PricingPage() {
  return (
    <div className="container py-24">
      <div className="mb-16 text-center">
        <h1 className="mb-4 text-4xl font-bold tracking-tight">Pricing</h1>
        <p className="text-muted-foreground text-lg">
          Simple credits. Every model. Cancel anytime.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`relative rounded-xl border p-8 ${
              plan.highlighted
                ? 'border-primary bg-primary/5 shadow-primary/10 shadow-lg'
                : 'border-border bg-card'
            }`}
          >
            {plan.highlighted && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                <span className="bg-primary text-primary-foreground rounded-full px-3 py-1 text-xs font-medium">
                  Most popular
                </span>
              </div>
            )}

            <div className="mb-6">
              <h2 className="mb-1 text-xl font-bold">{plan.name}</h2>
              <p className="text-muted-foreground text-sm">{plan.description}</p>
            </div>

            <div className="mb-6">
              <span className="text-4xl font-bold">${TIER_PRICES_USD[plan.id]}</span>
              {TIER_PRICES_USD[plan.id] > 0 && (
                <span className="text-muted-foreground"> / month</span>
              )}
            </div>

            <ul className="mb-8 space-y-3">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm">
                  <span className="text-primary mt-0.5">✓</span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <Link
              href={plan.ctaHref}
              className={`block w-full rounded-lg px-4 py-2.5 text-center text-sm font-medium transition-all ${
                plan.highlighted
                  ? 'bg-primary text-primary-foreground hover:opacity-90'
                  : 'border-border hover:bg-muted border'
              }`}
            >
              {plan.cta}
            </Link>
          </div>
        ))}
      </div>
    </div>
  )
}
