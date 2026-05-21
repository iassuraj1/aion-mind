'use client'

import { CheckCircle2, Cpu, CreditCard, Moon, Palette, Sun, SunMoon, X, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

import { cn } from '@/lib/utils'
import {
  PLANS,
  useSettingsStore,
  type Density,
  type FontSize,
  type ModelId,
  type Theme,
} from '@/stores/settings-store'

// ─────────────────────────────────────────────────────────────────────────────
// Shared primitives
// ─────────────────────────────────────────────────────────────────────────────

function formatNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toLocaleString()
}

function Row({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="border-border/40 flex items-center justify-between border-b px-6 py-4 last:border-b-0">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {description && <p className="text-muted-foreground mt-0.5 text-xs">{description}</p>}
      </div>
      <div className="ml-6 shrink-0">{children}</div>
    </div>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="border-border bg-card rounded-xl border">{children}</div>
}

function PillGroup<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: React.ReactNode }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="border-border bg-muted/30 flex items-center gap-0.5 rounded-lg border p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all',
            value === o.value
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab definitions
// ─────────────────────────────────────────────────────────────────────────────

type TabId = 'appearance' | 'model' | 'usage' | 'plan'

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'appearance', label: 'Appearance', icon: <Palette className="h-4 w-4" /> },
  { id: 'model', label: 'AI Model', icon: <Cpu className="h-4 w-4" /> },
  { id: 'usage', label: 'Token Usage', icon: <Zap className="h-4 w-4" /> },
  { id: 'plan', label: 'Your Plan', icon: <CreditCard className="h-4 w-4" /> },
]

// ─────────────────────────────────────────────────────────────────────────────
// Tab panels
// ─────────────────────────────────────────────────────────────────────────────

function AppearanceTab() {
  const theme = useSettingsStore((s) => s.theme)
  const setTheme = useSettingsStore((s) => s.setTheme)
  const density = useSettingsStore((s) => s.density)
  const setDensity = useSettingsStore((s) => s.setDensity)
  const fontSize = useSettingsStore((s) => s.fontSize)
  const setFontSize = useSettingsStore((s) => s.setFontSize)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
      root.classList.remove('light')
    } else if (theme === 'light') {
      root.classList.remove('dark')
      root.classList.add('light')
    } else {
      root.classList.toggle('dark', window.matchMedia('(prefers-color-scheme: dark)').matches)
    }
  }, [theme])

  return (
    <div className="space-y-5">
      <TabHeader title="Appearance" description="Customise how Aion Mind looks and feels." />

      <Card>
        <Row label="Theme" description="Choose your preferred colour scheme">
          <PillGroup<Theme>
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', label: 'Light', icon: <Sun className="h-3 w-3" /> },
              { value: 'dark', label: 'Dark', icon: <Moon className="h-3 w-3" /> },
              { value: 'system', label: 'System', icon: <SunMoon className="h-3 w-3" /> },
            ]}
          />
        </Row>

        <Row label="Message density" description="Space between messages in the chat">
          <PillGroup<Density>
            value={density}
            onChange={setDensity}
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'normal', label: 'Normal' },
              { value: 'spacious', label: 'Spacious' },
            ]}
          />
        </Row>

        <Row label="Font size" description="Text size inside the chat window">
          <PillGroup<FontSize>
            value={fontSize}
            onChange={setFontSize}
            options={[
              { value: 'sm', label: 'Small' },
              { value: 'md', label: 'Medium' },
              { value: 'lg', label: 'Large' },
            ]}
          />
        </Row>
      </Card>

      {/* Preview */}
      <div className="border-border bg-muted/20 rounded-xl border p-5">
        <p className="text-muted-foreground mb-3 text-xs font-semibold uppercase tracking-wider">
          Preview
        </p>
        <div className="space-y-5">
          <div className="flex gap-3">
            <div className="bg-muted flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs">
              U
            </div>
            <div className="bg-muted/60 max-w-[70%] rounded-2xl rounded-tl-sm px-4 py-2.5 text-sm">
              What can you help me with?
            </div>
          </div>
          <div className="flex flex-row-reverse gap-3">
            <div className="bg-primary text-primary-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs">
              ✦
            </div>
            <div className="bg-primary text-primary-foreground max-w-[70%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm">
              I can help with reasoning, writing, coding, research, and more!
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ModelTab() {
  const activeModel = useSettingsStore((s) => s.activeModel)
  const setActiveModel = useSettingsStore((s) => s.setActiveModel)

  const models: {
    value: ModelId
    name: string
    speed: string
    quality: string
    provider: string
    desc: string
  }[] = [
    {
      value: 'auto',
      name: 'Auto (Aion Mind)',
      speed: 'Adaptive',
      quality: 'Routed',
      provider: 'Aion Mind',
      desc: 'Aion picks the best configured model for each message and explains the choice.',
    },
    {
      value: 'consensus',
      name: 'Consensus (Top 2)',
      speed: 'Slower',
      quality: 'Judged',
      provider: 'Aion Mind',
      desc: 'Aion compares the top two configured models, judges the outputs, and returns the best answer.',
    },
    {
      value: 'gemini-2.5-flash',
      name: 'Gemini 2.5 Flash',
      speed: 'Fast',
      quality: 'Excellent',
      provider: 'Google',
      desc: 'Latest and most capable. Best for reasoning, coding, and complex tasks.',
    },
    {
      value: 'gemini-2.0-flash',
      name: 'Gemini 2.0 Flash',
      speed: 'Fast',
      quality: 'Great',
      provider: 'Google',
      desc: 'Stable and reliable. Good all-rounder for everyday conversations.',
    },
    {
      value: 'gemini-2.0-flash-lite',
      name: 'Gemini 2.0 Flash Lite',
      speed: 'Fastest',
      quality: 'Good',
      provider: 'Google',
      desc: 'Lightest model. Higher rate limits — best for quick, simple questions.',
    },
  ]

  return (
    <div className="space-y-5">
      <TabHeader
        title="AI Model"
        description="Choose Aion Mind auto routing or pin a specific Gemini model for your conversations."
      />

      <div className="space-y-5">
        {models.map((m) => (
          <button
            key={m.value}
            onClick={() => setActiveModel(m.value)}
            className={cn(
              'w-full rounded-xl border p-5 text-left transition-all',
              activeModel === m.value
                ? 'border-primary bg-primary/5 shadow-primary/10 shadow-sm'
                : 'border-border bg-card hover:border-border/80 hover:bg-muted/20'
            )}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{m.name}</span>
                  {activeModel === m.value && (
                    <span className="bg-primary/15 text-primary rounded-full px-2 py-0.5 text-[10px] font-semibold">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-muted-foreground mt-1 text-xs">{m.desc}</p>
              </div>
              <CheckCircle2
                className={cn(
                  'ml-4 mt-0.5 h-5 w-5 shrink-0 transition-colors',
                  activeModel === m.value ? 'text-primary' : 'text-muted-foreground/20'
                )}
              />
            </div>
            <div className="mt-3 flex gap-4">
              <Stat label="Speed" value={m.speed} />
              <Stat label="Quality" value={m.quality} />
              <Stat label="Provider" value={m.provider} />
            </div>
          </button>
        ))}
      </div>

      <div className="border-border bg-muted/10 rounded-xl border border-dashed p-5 text-center">
        <p className="text-muted-foreground text-sm font-medium">
          🔜 Claude 3.5 Sonnet, GPT-4o, Copilot, Llama 3 — coming in Phase 2
        </p>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-muted-foreground text-[10px]">{label}</span>
      <span className="text-xs font-medium">{value}</span>
    </div>
  )
}

function UsageTab() {
  const tokensUsed = useSettingsStore((s) => s.tokensUsedThisMonth)
  const resetUsage = useSettingsStore((s) => s.resetMonthlyUsage)
  const currentPlan = useSettingsStore((s) => s.currentPlan)
  const activeModel = useSettingsStore((s) => s.activeModel)

  const plan = PLANS.find((p) => p.id === currentPlan) ?? PLANS[0]!
  const tokensRemaining = Math.max(0, plan.monthlyTokens - tokensUsed)
  const usagePct = Math.min(100, (tokensUsed / plan.monthlyTokens) * 100)

  return (
    <div className="space-y-5">
      <TabHeader
        title="Token Usage"
        description="Track how many tokens you've used this month across all conversations."
      />

      {/* Big stat cards */}
      <div className="grid grid-cols-3 gap-4">
        {[
          {
            label: 'Used this month',
            value: formatNum(tokensUsed),
            color: 'text-foreground',
            bg: 'bg-muted/30',
          },
          {
            label: 'Remaining',
            value: formatNum(tokensRemaining),
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/5',
          },
          {
            label: 'Monthly limit',
            value: formatNum(plan.monthlyTokens),
            color: 'text-muted-foreground',
            bg: 'bg-muted/20',
          },
        ].map((s) => (
          <div
            key={s.label}
            className={cn('border-border rounded-xl border p-5 text-center', s.bg)}
          >
            <p className={cn('text-3xl font-bold tabular-nums', s.color)}>{s.value}</p>
            <p className="text-muted-foreground mt-1 text-[11px]">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Progress */}
      <Card>
        <div className="space-y-5 p-6">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Monthly usage</span>
            <span className="text-muted-foreground">{usagePct.toFixed(1)}%</span>
          </div>

          <div className="space-y-2">
            <div className="bg-muted h-3 w-full overflow-hidden rounded-full">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-700',
                  usagePct > 90 ? 'bg-destructive' : usagePct > 70 ? 'bg-yellow-500' : 'bg-primary'
                )}
                style={{ width: `${Math.max(usagePct, 1)}%` }}
              />
            </div>
            <div className="text-muted-foreground flex justify-between text-xs">
              <span>{formatNum(tokensUsed)} used</span>
              <span>{formatNum(tokensRemaining)} remaining</span>
            </div>
          </div>

          {usagePct > 90 && (
            <p className="bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-xs">
              ⚠️ Almost out of tokens. Consider upgrading your plan.
            </p>
          )}
        </div>
      </Card>

      {/* Details */}
      <Card>
        <Row label="Current plan" description="Determines your monthly token limit">
          <span className="bg-primary/10 text-primary rounded-full px-3 py-1 text-xs font-medium capitalize">
            {currentPlan}
          </span>
        </Row>
        <Row label="Active model" description="Model currently being used for chat">
          <span className="border-border text-muted-foreground rounded-full border px-3 py-1 text-xs">
            {activeModel}
          </span>
        </Row>
        <Row label="Reset counter" description="Manually reset your usage counter">
          <button
            onClick={resetUsage}
            className="border-border text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
          >
            Reset to 0
          </button>
        </Row>
      </Card>
    </div>
  )
}

function PlanTab() {
  const currentPlan = useSettingsStore((s) => s.currentPlan)
  const plan = PLANS.find((p) => p.id === currentPlan) ?? PLANS[0]!

  return (
    <div className="space-y-5">
      <TabHeader
        title="Your Plan"
        description="You are on the Free plan. Upgrade to unlock more tokens and features."
      />

      {/* Plan cards — compact, no wasted space */}
      <div className="grid grid-cols-3 gap-3">
        {PLANS.map((p) => {
          const isCurrent = p.id === currentPlan
          return (
            <div
              key={p.id}
              className={cn(
                'relative flex flex-col gap-3 rounded-xl border p-4 transition-all',
                isCurrent
                  ? 'border-primary bg-primary/5 shadow-primary/10 shadow-sm'
                  : 'border-border bg-card'
              )}
            >
              {isCurrent && (
                <div className="absolute -top-2.5 left-1/2 -translate-x-1/2">
                  <span className="bg-primary text-primary-foreground rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
                    Current plan
                  </span>
                </div>
              )}

              {/* Name + price in one row */}
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold">{p.name}</h3>
                <div className="text-right">
                  <span className="text-xl font-bold">${p.priceUsd}</span>
                  {p.priceUsd > 0 && (
                    <span className="text-muted-foreground ml-0.5 text-[11px]">/mo</span>
                  )}
                </div>
              </div>

              <p className="text-muted-foreground text-[11px]">
                {formatNum(p.monthlyTokens)} tokens / month
              </p>

              <ul className="space-y-1.5">
                {PLAN_FEATURES[p.id]?.map((f) => (
                  <li key={f} className="flex items-start gap-1.5 text-[11px]">
                    <span className="text-primary mt-0.5">✓</span>
                    <span className={isCurrent ? 'text-foreground' : 'text-muted-foreground'}>
                      {f}
                    </span>
                  </li>
                ))}
              </ul>

              {/* CTA pinned to bottom */}
              <div className="mt-auto pt-1">
                {isCurrent ? (
                  <div className="border-primary/30 text-primary flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium">
                    <CheckCircle2 className="h-3 w-3" />
                    Active plan
                  </div>
                ) : (
                  <button
                    onClick={() => alert('Stripe billing coming in Phase 1.')}
                    className={cn(
                      'w-full rounded-lg px-3 py-2 text-xs font-semibold transition-all',
                      p.priceUsd > plan.priceUsd
                        ? 'bg-primary text-primary-foreground hover:opacity-90'
                        : 'border-border text-muted-foreground hover:bg-muted border'
                    )}
                  >
                    {p.priceUsd > plan.priceUsd ? '↑ Upgrade' : '↓ Downgrade'}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Compare table — compact */}
      <Card>
        <div className="p-4">
          <p className="text-muted-foreground mb-3 text-[11px] font-semibold uppercase tracking-wider">
            Feature comparison
          </p>
          <div className="divide-border/50 divide-y">
            {COMPARE_ROWS.map((row) => (
              <div key={row.feature} className="grid grid-cols-4 py-2 text-xs">
                <span className="text-muted-foreground">{row.feature}</span>
                {(['free', 'pro', 'studio'] as const).map((pid) => (
                  <span
                    key={pid}
                    className={cn(
                      'text-center',
                      currentPlan === pid ? 'text-foreground font-medium' : 'text-muted-foreground'
                    )}
                  >
                    {row[pid]}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Static data
// ─────────────────────────────────────────────────────────────────────────────

const PLAN_FEATURES: Record<string, string[]> = {
  free: ['Gemini 2.0 Flash', 'Conversation history', 'Community support'],
  pro: [
    'All Gemini models',
    'Claude + GPT-4 + Copilot (Phase 2)',
    'Memory across sessions',
    'File uploads',
    'Priority support',
  ],
  studio: [
    'Everything in Pro',
    'Image generation',
    'Podcast mode (ElevenLabs)',
    'API access',
    'Dedicated support',
  ],
}

const COMPARE_ROWS = [
  { feature: 'Monthly tokens', free: '100K', pro: '1M', studio: '5M' },
  { feature: 'Models', free: 'Gemini', pro: 'All', studio: 'All' },
  { feature: 'Conversation history', free: '7 days', pro: 'Unlimited', studio: 'Unlimited' },
  { feature: 'Memory engine', free: '—', pro: '✓', studio: '✓' },
  { feature: 'File uploads', free: '—', pro: '✓', studio: '✓' },
  { feature: 'Image generation', free: '—', pro: '—', studio: '✓' },
  { feature: 'API access', free: '—', pro: '—', studio: '✓' },
]

// ─────────────────────────────────────────────────────────────────────────────
// TabHeader
// ─────────────────────────────────────────────────────────────────────────────

function TabHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="border-border/40 border-b pb-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-muted-foreground mt-0.5 text-xs">{description}</p>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<TabId>('appearance')
  const router = useRouter()

  const PANELS: Record<TabId, React.ReactNode> = {
    appearance: <AppearanceTab />,
    model: <ModelTab />,
    usage: <UsageTab />,
    plan: <PlanTab />,
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Left nav tabs */}
      <nav className="border-border/40 bg-muted/20 flex w-52 shrink-0 flex-col gap-1 border-r p-4 pt-6">
        {/* Header row with close button */}
        <div className="mb-2 flex items-center justify-between px-3">
          <p className="text-muted-foreground/60 text-[11px] font-semibold uppercase tracking-widest">
            Settings
          </p>
          <button
            onClick={() => router.back()}
            title="Close settings"
            className="text-muted-foreground hover:bg-muted hover:text-foreground flex h-6 w-6 items-center justify-center rounded-md transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-all',
              activeTab === tab.id
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Content — full width, no centering */}
      <div className="flex-1 overflow-y-auto">
        <div className="px-10 py-8">{PANELS[activeTab]}</div>
      </div>
    </div>
  )
}
