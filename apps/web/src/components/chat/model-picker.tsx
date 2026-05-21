'use client'

import { Check, ChevronDown, Lock, Sparkles, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import {
  ALL_MODELS,
  PROVIDER_ORDER,
  UNLOCKED_PROVIDERS,
  useSettingsStore,
  type ModelId,
} from '@/stores/settings-store'

// Provider logos/icons as emoji (replace with real SVGs later)
const PROVIDER_ICON: Record<string, string> = {
  'Aion Mind': '✦',
  Google: 'G',
  Anthropic: 'A',
  OpenAI: '⊕',
  Microsoft: 'C',
  DeepSeek: 'D',
  xAI: 'X',
  Meta: 'M',
}

const BADGE_COLORS: Record<string, string> = {
  green: 'bg-emerald-500/15 text-emerald-400',
  blue: 'bg-blue-500/15 text-blue-400',
  orange: 'bg-orange-500/15 text-orange-400',
  violet: 'bg-violet-500/15 text-violet-400',
  teal: 'bg-teal-500/15 text-teal-400',
}

export function ModelPicker() {
  const activeModel = useSettingsStore((s) => s.activeModel)
  const setActiveModel = useSettingsStore((s) => s.setActiveModel)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const currentModel = ALL_MODELS.find((m) => m.id === activeModel) ?? ALL_MODELS[1]!

  // Close on outside click
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Group models by provider in display order
  const grouped = PROVIDER_ORDER.map((provider) => ({
    provider,
    models: ALL_MODELS.filter((m) => m.provider === provider),
  })).filter((g) => g.models.length > 0)

  function handleSelect(id: ModelId, unlocked: boolean) {
    if (!unlocked) {
      alert(
        `${ALL_MODELS.find((m) => m.id === id)?.name} requires an API key.\n\nGo to Settings → AI Model to add your key.`
      )
      return
    }
    setActiveModel(id)
    setOpen(false)
  }

  return (
    <div ref={ref} className="relative self-end">
      {/* Trigger button — sits at bottom-left of composer */}
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'border-border/50 bg-muted/30 text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all',
          open && 'border-border bg-muted text-foreground'
        )}
      >
        <span className="text-primary/80 text-[10px] font-bold">
          {PROVIDER_ICON[currentModel.provider] ?? '✦'}
        </span>
        <span className="max-w-[120px] truncate">{currentModel.name}</span>
        <ChevronDown
          className={cn('h-3 w-3 transition-transform duration-200', open && 'rotate-180')}
        />
      </button>

      {/* Dropdown — opens upward from bottom-left */}
      {open && (
        <div className="border-border bg-background absolute bottom-full left-0 z-50 mb-2 w-80 overflow-hidden rounded-xl border shadow-2xl shadow-black/50">
          {/* Header */}
          <div className="border-border/50 border-b px-4 py-3">
            <p className="text-xs font-semibold">Choose a model</p>
            <p className="text-muted-foreground mt-0.5 text-[11px]">
              🔒 Locked models need an API key in Settings
            </p>
          </div>

          {/* Model list */}
          <div className="max-h-[420px] overflow-y-auto">
            {grouped.map(({ provider, models }) => {
              const isProviderUnlocked = UNLOCKED_PROVIDERS.includes(provider)
              return (
                <div key={provider}>
                  {/* Provider header */}
                  <div className="border-border/30 bg-muted/20 flex items-center gap-2 border-b px-4 py-2">
                    <span className="text-foreground/60 text-[11px] font-bold">
                      {PROVIDER_ICON[provider]} {provider}
                    </span>
                    {!isProviderUnlocked && (
                      <span className="text-muted-foreground/50 ml-auto flex items-center gap-0.5 text-[10px]">
                        <Lock className="h-2.5 w-2.5" /> Add API key
                      </span>
                    )}
                  </div>

                  {/* Models */}
                  {models.map((model) => {
                    const isActive = model.id === activeModel
                    const isUnlocked = UNLOCKED_PROVIDERS.includes(model.provider)

                    return (
                      <button
                        key={model.id}
                        onClick={() => handleSelect(model.id, isUnlocked)}
                        className={cn(
                          'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors',
                          isActive
                            ? 'bg-primary/8 text-foreground'
                            : isUnlocked
                              ? 'hover:bg-muted/50 text-foreground'
                              : 'text-muted-foreground/60 hover:bg-muted/20 cursor-pointer'
                        )}
                      >
                        {/* Check / Lock */}
                        <div className="mt-0.5 h-4 w-4 shrink-0">
                          {isActive ? (
                            <Check className="text-primary h-4 w-4" />
                          ) : !isUnlocked ? (
                            <Lock className="text-muted-foreground/40 h-3.5 w-3.5" />
                          ) : null}
                        </div>

                        {/* Info */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-medium">{model.name}</span>
                            {model.badge && (
                              <span
                                className={cn(
                                  'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                                  model.badgeColor
                                    ? BADGE_COLORS[model.badgeColor]
                                    : 'bg-muted text-muted-foreground'
                                )}
                              >
                                {model.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-muted-foreground/70 mt-0.5 line-clamp-1 text-[11px] leading-tight">
                            {model.description}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>

          {/* Footer */}
          <div className="border-border/50 bg-muted/10 border-t px-4 py-2.5 text-center">
            <p className="text-muted-foreground text-[11px]">
              <Sparkles className="mr-1 inline h-3 w-3" />
              More providers added each phase · Phase 2 unlocks Claude, GPT-4 & Copilot
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
