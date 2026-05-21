'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'dark' | 'light' | 'system'
export type Density = 'compact' | 'normal' | 'spacious'
export type FontSize = 'sm' | 'md' | 'lg'

// All supported model IDs
export type ModelId =
  | 'auto'
  | 'consensus'
  | 'gemini-2.5-flash'
  | 'gemini-2.0-flash'
  | 'gemini-2.0-flash-lite'
  | 'claude-opus-4-7'
  | 'claude-sonnet-4-6'
  | 'claude-haiku-4-5'
  | 'gpt-4o'
  | 'gpt-4o-mini'
  | 'o1'
  | 'microsoft-copilot'
  | 'deepseek-v3'
  | 'deepseek-r1'
  | 'grok-2'
  | 'llama-3.3-70b'
  | 'llama-3.1-8b'

export interface AIModel {
  id: ModelId
  name: string
  provider: string
  providerKey: string // env var name needed to unlock
  description: string
  badge?: string // e.g. "Fast" | "Smart" | "New"
  badgeColor?: string
}

export const ALL_MODELS: AIModel[] = [
  // Auto
  {
    id: 'auto',
    provider: 'Aion Mind',
    providerKey: '',
    name: 'Auto (Best for you)',
    description: 'Aion Mind picks the best model for each message',
    badge: 'Smart',
    badgeColor: 'violet',
  },
  {
    id: 'consensus',
    provider: 'Aion Mind',
    providerKey: '',
    name: 'Consensus (Top 2)',
    description: 'Aion compares the top two models and judges the best answer',
    badge: 'Judge',
    badgeColor: 'teal',
  },
  // Google
  {
    id: 'gemini-2.5-flash',
    provider: 'Google',
    providerKey: 'GOOGLE_AI_API_KEY',
    name: 'Gemini 2.5 Flash',
    description: 'Latest Gemini — fast, capable, great for most tasks',
    badge: 'New',
    badgeColor: 'blue',
  },
  {
    id: 'gemini-2.0-flash',
    provider: 'Google',
    providerKey: 'GOOGLE_AI_API_KEY',
    name: 'Gemini 2.0 Flash',
    description: 'Stable and reliable for everyday conversations',
  },
  {
    id: 'gemini-2.0-flash-lite',
    provider: 'Google',
    providerKey: 'GOOGLE_AI_API_KEY',
    name: 'Gemini 2.0 Flash Lite',
    description: 'Lightest Gemini — fastest responses, higher rate limit',
    badge: 'Fast',
    badgeColor: 'green',
  },
  // Anthropic
  {
    id: 'claude-opus-4-7',
    provider: 'Anthropic',
    providerKey: 'ANTHROPIC_API_KEY',
    name: 'Claude Opus 4',
    description: 'Most intelligent Claude — complex reasoning & analysis',
    badge: 'Smart',
    badgeColor: 'orange',
  },
  {
    id: 'claude-sonnet-4-6',
    provider: 'Anthropic',
    providerKey: 'ANTHROPIC_API_KEY',
    name: 'Claude Sonnet 4',
    description: 'Best balance of intelligence and speed',
    badge: 'Popular',
    badgeColor: 'orange',
  },
  {
    id: 'claude-haiku-4-5',
    provider: 'Anthropic',
    providerKey: 'ANTHROPIC_API_KEY',
    name: 'Claude Haiku 4',
    description: 'Fastest Claude — quick responses at lower cost',
    badge: 'Fast',
    badgeColor: 'green',
  },
  // OpenAI
  {
    id: 'gpt-4o',
    provider: 'OpenAI',
    providerKey: 'OPENAI_API_KEY',
    name: 'GPT-4o',
    description: "OpenAI's flagship — great at vision and reasoning",
    badge: 'Popular',
    badgeColor: 'teal',
  },
  {
    id: 'gpt-4o-mini',
    provider: 'OpenAI',
    providerKey: 'OPENAI_API_KEY',
    name: 'GPT-4o mini',
    description: 'Fast and affordable GPT-4 level intelligence',
    badge: 'Fast',
    badgeColor: 'green',
  },
  {
    id: 'o1',
    provider: 'OpenAI',
    providerKey: 'OPENAI_API_KEY',
    name: 'o1',
    description: 'OpenAI reasoning model — thinks before answering',
    badge: 'Smart',
    badgeColor: 'violet',
  },
  // Microsoft
  {
    id: 'microsoft-copilot',
    provider: 'Microsoft',
    providerKey: 'MICROSOFT_COPILOT_API_KEY',
    name: 'Microsoft Copilot',
    description: 'Microsoft assistant for productivity, web, and everyday tasks',
    badge: 'New',
    badgeColor: 'blue',
  },
  // DeepSeek
  {
    id: 'deepseek-v3',
    provider: 'DeepSeek',
    providerKey: 'DEEPSEEK_API_KEY',
    name: 'DeepSeek V3',
    description: 'Open-source powerhouse — great coding & reasoning',
    badge: 'New',
    badgeColor: 'blue',
  },
  {
    id: 'deepseek-r1',
    provider: 'DeepSeek',
    providerKey: 'DEEPSEEK_API_KEY',
    name: 'DeepSeek R1',
    description: 'Reasoning-focused — step-by-step thinking',
    badge: 'Smart',
    badgeColor: 'violet',
  },
  // xAI
  {
    id: 'grok-2',
    provider: 'xAI',
    providerKey: 'XAI_API_KEY',
    name: 'Grok 2',
    description: "xAI's model — real-time knowledge & witty responses",
  },
  // Meta
  {
    id: 'llama-3.3-70b',
    provider: 'Meta',
    providerKey: 'GROQ_API_KEY',
    name: 'Llama 3.3 70B',
    description: "Meta's open model via Groq — ultra-fast inference",
    badge: 'Fast',
    badgeColor: 'green',
  },
  {
    id: 'llama-3.1-8b',
    provider: 'Meta',
    providerKey: 'GROQ_API_KEY',
    name: 'Llama 3.1 8B',
    description: 'Smallest Llama — best for simple, quick tasks',
    badge: 'Fast',
    badgeColor: 'green',
  },
]

export const PROVIDER_ORDER = [
  'Aion Mind',
  'Google',
  'Anthropic',
  'OpenAI',
  'Microsoft',
  'DeepSeek',
  'xAI',
  'Meta',
]

export interface Plan {
  id: 'free' | 'pro' | 'studio'
  name: string
  monthlyTokens: number
  priceUsd: number
}

export const PLANS: Plan[] = [
  { id: 'free', name: 'Free', monthlyTokens: 100_000, priceUsd: 0 },
  { id: 'pro', name: 'Pro', monthlyTokens: 1_000_000, priceUsd: 20 },
  { id: 'studio', name: 'Studio', monthlyTokens: 5_000_000, priceUsd: 80 },
]

// Models that are actually usable right now (have API key configured in env)
// In dev: only Google models work via GOOGLE_AI_API_KEY in .env.local
export const UNLOCKED_PROVIDERS = ['Aion Mind', 'Google']

interface SettingsStore {
  theme: Theme
  density: Density
  fontSize: FontSize
  activeModel: ModelId
  currentPlan: Plan['id']
  tokensUsedThisMonth: number

  setTheme: (t: Theme) => void
  setDensity: (d: Density) => void
  setFontSize: (f: FontSize) => void
  setActiveModel: (m: ModelId) => void
  addTokensUsed: (n: number) => void
  resetMonthlyUsage: () => void
}

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      theme: 'dark',
      density: 'normal',
      fontSize: 'md',
      activeModel: 'auto',
      currentPlan: 'free',
      tokensUsedThisMonth: 0,

      setTheme: (theme) => set({ theme }),
      setDensity: (density) => set({ density }),
      setFontSize: (fontSize) => set({ fontSize }),
      setActiveModel: (activeModel) => set({ activeModel }),
      addTokensUsed: (n) => set((s) => ({ tokensUsedThisMonth: s.tokensUsedThisMonth + n })),
      resetMonthlyUsage: () => set({ tokensUsedThisMonth: 0 }),
    }),
    { name: 'aion-settings' }
  )
)
