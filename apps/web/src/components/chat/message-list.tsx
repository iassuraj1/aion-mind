'use client'

import { Brain, Code2, Pen, Search } from 'lucide-react'
import { BackgroundCanvas } from '@/components/ui/background-canvas'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import type { Message } from '@/stores/chat-store'
import { useChatStore } from '@/stores/chat-store'
import { useSettingsStore, type ModelId } from '@/stores/settings-store'
import { MessageBubble } from './message-bubble'

// Stable empty array — prevents React 19 useSyncExternalStore infinite loop
const EMPTY: Message[] = []

// ── Beautiful empty state ─────────────────────────────────────────────────────

function EmptyState({ conversationId }: { conversationId: string }) {
  const router = useRouter()
  const activeModel = useSettingsStore((s) => s.activeModel)
  const setActiveModel = useSettingsStore((s) => s.setActiveModel)
  const [toast, setToast] = useState<string | null>(null)

  function handleProviderClick(modelId: ModelId, name: string, unlocked: boolean) {
    if (!unlocked) {
      setToast(`Add ${name} API key in Settings → AI Model`)
      setTimeout(() => setToast(null), 3000)
      return
    }
    setActiveModel(modelId)
    setToast(`Switched to ${name}`)
    setTimeout(() => setToast(null), 2000)
  }

  async function handleQuick(prompt: string) {
    router.push(`/chat/${conversationId}?prompt=${encodeURIComponent(prompt)}`)
  }

  return (
    <div className="relative flex flex-1 flex-col items-center overflow-y-auto overflow-x-hidden px-4 py-6 sm:px-6">
      {/* 3-D animated background */}
      <BackgroundCanvas />

      {/* Ambient glow */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="bg-primary/[0.04] absolute left-1/2 top-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[120px]" />
        <div className="absolute left-1/4 top-1/3 h-[250px] w-[250px] rounded-full bg-violet-500/[0.04] blur-[80px]" />
        <div className="absolute bottom-1/3 right-1/4 h-[200px] w-[200px] rounded-full bg-blue-500/[0.04] blur-[80px]" />
      </div>

      <div className="relative z-10 my-auto flex w-full max-w-xl flex-col items-center gap-6 sm:gap-8">
        {/* ── Logo ── */}
        <div className="flex w-full flex-col items-center gap-4">
          {/* Animated rings */}
          <div className="relative flex h-24 w-24 items-center justify-center">
            <div className="border-primary/15 absolute inset-0 animate-[spin_10s_linear_infinite] rounded-full border" />
            <div className="border-primary/10 absolute inset-1.5 animate-[spin_7s_linear_infinite_reverse] rounded-full border" />
            <div className="border-primary/5 absolute inset-3 rounded-full border" />
            <div className="from-primary/20 to-primary/5 shadow-primary/20 ring-primary/25 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br shadow-xl ring-1">
              <span className="text-primary text-3xl leading-none drop-shadow-sm">✦</span>
            </div>
          </div>

          {/* Brand */}
          <div className="space-y-1 text-center">
            <h1 className="from-foreground via-foreground/80 to-foreground/40 bg-gradient-to-b bg-clip-text text-4xl font-black tracking-[0.18em] text-transparent">
              AION MIND
            </h1>
            <p className="text-primary/50 text-[11px] font-semibold uppercase tracking-[0.35em]">
              One mind · Every model
            </p>
          </div>

          {/* Tagline */}
          <p className="text-muted-foreground/80 max-w-sm text-center text-sm leading-relaxed">
            The AI super-app that routes every message to the
            <span className="text-foreground/90 font-medium"> perfect model</span> automatically.
          </p>

          {/* Clickable provider pills — single line, no wrap */}
          <div className="scrollbar-none w-[min(100vw-2rem,48rem)] max-w-[calc(100vw-2rem)] overflow-x-auto px-3 py-1">
            <div className="mx-auto flex w-max items-center gap-1.5">
              {PROVIDERS.map((p) => {
                const isActive = activeModel === p.modelId
                return (
                  <button
                    key={p.name}
                    onClick={() => handleProviderClick(p.modelId, p.name, p.unlocked)}
                    title={p.unlocked ? `Switch to ${p.name}` : `${p.name} — add API key to unlock`}
                    className={cn(
                      'group relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11px] font-semibold leading-none backdrop-blur-sm transition-colors duration-200',
                      isActive
                        ? cn(PROVIDER_COLORS[p.color], 'ring-current/20 shadow-md ring-1')
                        : p.unlocked
                          ? cn(
                              'border-border/40 bg-muted/20 text-muted-foreground/70',
                              `hover:${PROVIDER_COLORS[p.color] ?? ''}`
                            )
                          : 'border-border/30 bg-muted/10 text-muted-foreground/40 hover:border-border/50 hover:text-muted-foreground/60 cursor-pointer'
                    )}
                  >
                    <span className="shrink-0 text-[10px] font-black opacity-80">{p.icon}</span>
                    <span className="shrink-0 whitespace-nowrap">{p.name}</span>
                    {isActive && (
                      <span className="ml-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-80" />
                    )}
                    {!p.unlocked && (
                      <span className="ml-0.5 shrink-0 text-[9px] opacity-50">🔒</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Toast notification */}
          {toast && (
            <div className="animate-in fade-in slide-in-from-bottom-2 border-border bg-background/90 text-foreground rounded-lg border px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-sm duration-200">
              {toast}
            </div>
          )}
        </div>

        {/* ── Divider ── */}
        <div className="flex w-full items-center gap-3">
          <div className="to-border/40 h-px flex-1 bg-gradient-to-r from-transparent" />
          <span className="text-muted-foreground/30 text-[10px] font-semibold uppercase tracking-widest">
            Try asking
          </span>
          <div className="to-border/40 h-px flex-1 bg-gradient-to-l from-transparent" />
        </div>

        {/* ── Quick start grid ── */}
        <div className="grid w-full grid-cols-2 gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              onClick={() => handleQuick(s.prompt)}
              className="border-border/40 bg-muted/10 hover:border-primary/25 hover:bg-primary/[0.04] hover:shadow-primary/5 group flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all hover:shadow-md active:scale-[0.98]"
            >
              <div className="bg-muted/60 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all">
                {s.icon}
              </div>
              <div className="min-w-0">
                <p className="text-foreground/80 truncate text-xs font-semibold">{s.label}</p>
                <p className="text-muted-foreground/60 mt-0.5 text-[11px] leading-tight">
                  {s.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function MessageList({ conversationId }: { conversationId: string }) {
  const messages = useChatStore((s) => s.messages[conversationId] ?? EMPTY)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  if (messages.length === 0) {
    return <EmptyState conversationId={conversationId} />
  }

  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-6">
      {messages.map((msg) => (
        <MessageBubble key={msg.id} message={msg} conversationId={conversationId} />
      ))}
      <div ref={bottomRef} />
    </div>
  )
}

// ── Static data ───────────────────────────────────────────────────────────────

const PROVIDERS: {
  icon: string
  name: string
  modelId: ModelId
  unlocked: boolean
  color: string
}[] = [
  { icon: 'G', name: 'Gemini', modelId: 'gemini-2.5-flash', unlocked: true, color: 'blue' },
  { icon: 'A', name: 'Claude', modelId: 'claude-sonnet-4-6', unlocked: false, color: 'orange' },
  { icon: '⊕', name: 'GPT-4', modelId: 'gpt-4o', unlocked: false, color: 'teal' },
  { icon: 'C', name: 'Copilot', modelId: 'microsoft-copilot', unlocked: false, color: 'cyan' },
  { icon: 'D', name: 'DeepSeek', modelId: 'deepseek-v3', unlocked: false, color: 'violet' },
  { icon: 'X', name: 'Grok', modelId: 'grok-2', unlocked: false, color: 'gray' },
  { icon: 'M', name: 'Llama', modelId: 'llama-3.3-70b', unlocked: false, color: 'purple' },
]

const PROVIDER_COLORS: Record<string, string> = {
  blue: 'border-blue-500/40   bg-blue-500/10   text-blue-400',
  cyan: 'border-cyan-500/40   bg-cyan-500/10   text-cyan-400',
  orange: 'border-orange-500/40 bg-orange-500/10 text-orange-400',
  teal: 'border-teal-500/40   bg-teal-500/10   text-teal-400',
  violet: 'border-violet-500/40 bg-violet-500/10 text-violet-400',
  gray: 'border-border/60     bg-muted/30      text-muted-foreground',
  purple: 'border-purple-500/40 bg-purple-500/10 text-purple-400',
}

const SUGGESTIONS = [
  {
    icon: <Brain className="h-3.5 w-3.5" />,
    label: 'Deep reasoning',
    description: 'Complex problem solving',
    prompt: 'Help me think through a complex problem step by step.',
  },
  {
    icon: <Pen className="h-3.5 w-3.5" />,
    label: 'Creative writing',
    description: 'Stories, essays & copy',
    prompt: 'Help me write something creative and compelling.',
  },
  {
    icon: <Code2 className="h-3.5 w-3.5" />,
    label: 'Code & debug',
    description: 'Generate & review code',
    prompt: 'Help me write, review or debug some code.',
  },
  {
    icon: <Search className="h-3.5 w-3.5" />,
    label: 'Research topic',
    description: 'In-depth exploration',
    prompt: 'Help me research and summarise a topic in depth.',
  },
]
