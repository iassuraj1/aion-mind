'use client'

import { ArrowRight, Brain, Code2, Pen, Search, Sparkles } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { BackgroundCanvas } from '@/components/ui/background-canvas'
import { useChatStore } from '@/stores/chat-store'

export default function ChatPage() {
  const router = useRouter()
  const createConversation = useChatStore((s) => s.createConversation)

  function handleNew() {
    const id = createConversation()
    router.push(`/chat/${id}`)
  }

  function handleQuickStart(prompt: string) {
    const id = createConversation()
    router.push(`/chat/${id}?prompt=${encodeURIComponent(prompt)}`)
  }

  return (
    <div className="relative flex flex-1 flex-col items-center overflow-y-auto overflow-x-hidden px-4 py-6 sm:px-6">
      {/* 3-D animated background */}
      <BackgroundCanvas />

      {/* ── Background glow ── */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="bg-primary/5 absolute left-1/2 top-1/3 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[100px]" />
        <div className="absolute left-1/3 top-2/3 h-[300px] w-[300px] rounded-full bg-violet-500/5 blur-[80px]" />
        <div className="absolute right-1/4 top-1/4 h-[250px] w-[250px] rounded-full bg-blue-500/5 blur-[80px]" />
      </div>

      <div className="relative z-10 my-auto flex w-full max-w-2xl flex-col items-center gap-6 sm:gap-10">
        {/* ── AION MIND hero ── */}
        <div className="flex flex-col items-center gap-5 text-center">
          {/* Animated logo mark */}
          <div className="relative flex h-20 w-20 items-center justify-center">
            {/* Outer ring */}
            <div className="border-primary/20 absolute inset-0 animate-[spin_8s_linear_infinite] rounded-full border" />
            <div className="border-primary/10 absolute inset-2 animate-[spin_6s_linear_infinite_reverse] rounded-full border" />
            {/* Core */}
            <div className="bg-primary/10 shadow-primary/20 ring-primary/30 flex h-12 w-12 items-center justify-center rounded-full shadow-lg ring-1">
              <span className="text-primary text-2xl">✦</span>
            </div>
          </div>

          {/* Brand name */}
          <div className="space-y-1">
            <h1 className="from-foreground via-foreground/90 to-foreground/50 bg-gradient-to-b bg-clip-text text-5xl font-black tracking-[0.15em] text-transparent">
              AION MIND
            </h1>
            <p className="text-primary/60 text-xs font-semibold uppercase tracking-[0.3em]">
              One mind. Every model.
            </p>
          </div>

          {/* Description */}
          <p className="text-muted-foreground max-w-md text-sm leading-relaxed">
            The AI super-app that automatically routes your queries to the
            <span className="text-foreground/80"> best model</span> for every task — Claude, Gemini,
            GPT-4, Copilot, and more.
          </p>

          {/* Floating model badges */}
          <div className="scrollbar-none w-[min(100vw-2rem,48rem)] max-w-[calc(100vw-2rem)] overflow-x-auto px-3 py-1">
            <div className="mx-auto flex w-max items-center gap-2">
              {PROVIDERS.map((p) => (
                <span
                  key={p.name}
                  className="border-border/60 bg-muted/30 text-muted-foreground flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-medium leading-none backdrop-blur-sm"
                >
                  <span className="shrink-0">{p.icon}</span>
                  <span className="shrink-0 whitespace-nowrap">{p.name}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Start conversation button ── */}
        <div className="flex flex-col items-center gap-3">
          <p className="text-muted-foreground/50 text-xs font-medium uppercase tracking-widest">
            Start a conversation
          </p>
          <button
            onClick={handleNew}
            className="bg-primary text-primary-foreground shadow-primary/25 hover:shadow-primary/40 group relative flex items-center gap-3 overflow-hidden rounded-2xl px-8 py-3.5 text-sm font-semibold shadow-xl transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            {/* Shimmer */}
            <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
            <Sparkles className="h-4 w-4" />
            New conversation
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>

        {/* ── Quick start cards ── */}
        <div className="w-full space-y-2">
          <p className="text-muted-foreground/40 text-center text-[11px] font-semibold uppercase tracking-widest">
            Or pick a starting point
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {QUICK_STARTS.map((item) => (
              <button
                key={item.label}
                onClick={() => handleQuickStart(item.prompt)}
                className="border-border/50 bg-muted/20 hover:border-primary/30 hover:bg-primary/5 hover:shadow-primary/5 group flex flex-col gap-2.5 rounded-xl border p-4 text-left transition-all hover:shadow-md"
              >
                <div className="bg-muted/60 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary flex h-8 w-8 items-center justify-center rounded-lg transition-colors">
                  {item.icon}
                </div>
                <div>
                  <p className="text-xs font-semibold">{item.label}</p>
                  <p className="text-muted-foreground/70 mt-0.5 text-[11px]">{item.description}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const PROVIDERS = [
  { icon: 'G', name: 'Gemini' },
  { icon: 'A', name: 'Claude' },
  { icon: '⊕', name: 'GPT-4' },
  { icon: 'C', name: 'Copilot' },
  { icon: 'D', name: 'DeepSeek' },
  { icon: 'X', name: 'Grok' },
  { icon: 'M', name: 'Llama' },
]

const QUICK_STARTS = [
  {
    icon: <Brain className="h-4 w-4" />,
    label: 'Deep reasoning',
    description: 'Complex analysis',
    prompt: 'Help me think through a complex problem step by step.',
  },
  {
    icon: <Pen className="h-4 w-4" />,
    label: 'Creative writing',
    description: 'Stories & essays',
    prompt: 'Help me write something creative and compelling.',
  },
  {
    icon: <Code2 className="h-4 w-4" />,
    label: 'Code & debug',
    description: 'Generate & review',
    prompt: 'Help me write and review some code.',
  },
  {
    icon: <Search className="h-4 w-4" />,
    label: 'Research',
    description: 'Explore a topic',
    prompt: 'Help me research and summarise a topic in depth.',
  },
]
