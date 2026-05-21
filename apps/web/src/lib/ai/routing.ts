import { hasUsableEnvValue } from '@/lib/env-values'

import { inferProvider } from './pricing'
import type { CoreMessage } from './types'

export const DEFAULT_AUTO_MODEL = 'gemini-2.5-flash'
export const FAST_GENERAL_MODEL = 'gemini-2.0-flash-lite'
export const CONSENSUS_MODEL = 'consensus'
export const AUTO_CONSENSUS_CONFIDENCE_THRESHOLD = 0.65

const CODING_RE =
  /\b(code|debug|bug|typescript|javascript|python|react|next\.?js|sql|api|stack trace|error|exception|function|component)\b/
const REASONING_RE =
  /\b(reason|analyze|analysis|strategy|plan|architecture|compare|decide|evaluate|pros and cons|trade[- ]?off|complex)\b/
const CREATIVE_RE =
  /\b(write|rewrite|story|essay|copy|caption|brand|tone|creative|poem|script|email|pitch)\b/
const RESEARCH_RE = /\b(research|summarize|explain|learn|overview|details|document|report|notes)\b/
const GREETING_RE = /^\s*(hi|hello|hey|thanks|thank you|ok|okay)[!.?\s]*$/i
const GREETING_WORD_RE = /\b(hi|hello|hey)\b/
const VAGUE_GENERAL_RE =
  /\b(help me|what should i|which one|which is better|best way|improve this|make this better|do this|this file|my project)\b/

const MODEL_ALIASES: Record<string, string> = {
  'llama-3.3-70b': 'llama-3.3-70b-versatile',
  'llama-3.1-8b': 'llama-3.1-8b-instant',
}

const MODEL_LABELS: Record<string, string> = {
  'gemini-2.5-flash': 'Gemini',
  'gemini-2.0-flash': 'Gemini',
  'gemini-2.0-flash-lite': 'Gemini',
  'claude-sonnet-4-6': 'Claude',
  'claude-haiku-4-5': 'Claude',
  'gpt-4o': 'GPT-4o',
  'gpt-4o-mini': 'GPT-4o mini',
  o1: 'OpenAI o1',
  'llama-3.3-70b-versatile': 'Llama',
  'llama-3.1-8b-instant': 'Llama',
}

export type EnvLike = Record<string, string | undefined>

interface RoutingRule {
  taskType: string
  reason: string
  preferredModels: string[]
  confidence: number
  temperature: number
  maxTokens: number
}

export interface RoutingLearningSignal {
  taskType: string
  model: string
  score: number
  upvotes: number
  downvotes: number
  sampleCount: number
}

export interface RoutingOptions {
  learning?: RoutingLearningSignal[]
}

export interface ModelDecision {
  requestedModel: string
  model: string
  modelLabel: string
  candidateModels: string[]
  candidateLabels: string[]
  taskType: string
  reason: string
  confidence: number
  isAuto: boolean
  usedFallback: boolean
  temperature: number
  maxTokens: number
}

function isFilled(value: string | undefined): boolean {
  return hasUsableEnvValue(value)
}

export function isModelConfigured(model: string, env: EnvLike): boolean {
  try {
    switch (inferProvider(model)) {
      case 'anthropic':
        return isFilled(env.ANTHROPIC_API_KEY)
      case 'openai':
        return isFilled(env.OPENAI_API_KEY)
      case 'google':
        return isFilled(env.GOOGLE_AI_API_KEY)
      case 'groq':
        return isFilled(env.GROQ_API_KEY)
      default:
        return false
    }
  } catch {
    return false
  }
}

function pickConfiguredModel(
  preferredModels: string[],
  env: EnvLike
): { model: string; usedFallback: boolean } {
  for (const model of preferredModels) {
    if (isModelConfigured(model, env)) {
      return { model, usedFallback: model !== preferredModels[0] }
    }
  }

  return { model: DEFAULT_AUTO_MODEL, usedFallback: preferredModels[0] !== DEFAULT_AUTO_MODEL }
}

function pickConfiguredModels(preferredModels: string[], env: EnvLike, count: number): string[] {
  const configuredModels = preferredModels.filter(
    (model, index) => preferredModels.indexOf(model) === index && isModelConfigured(model, env)
  )

  if (configuredModels.length > 0) return configuredModels.slice(0, count)
  return [DEFAULT_AUTO_MODEL]
}

function effectiveLearningScore(signal: RoutingLearningSignal): number {
  const sampleWeight = Math.min(1, Math.max(1, signal.sampleCount) / 3)
  return signal.score * sampleWeight
}

function learningSignalFor(
  learning: RoutingLearningSignal[],
  taskType: string,
  model: string
): RoutingLearningSignal | undefined {
  return learning.find((signal) => signal.taskType === taskType && signal.model === model)
}

function applyLearningToPreferredModels(
  preferredModels: string[],
  taskType: string,
  learning: RoutingLearningSignal[] = []
): { preferredModels: string[]; changed: boolean } {
  if (learning.length === 0) return { preferredModels, changed: false }

  const ranked = preferredModels
    .map((model, index) => {
      const signal = learningSignalFor(learning, taskType, model)
      return {
        model,
        index,
        score: signal ? effectiveLearningScore(signal) : 0,
      }
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return a.index - b.index
    })

  const learnedPreferredModels = ranked.map((entry) => entry.model)
  return {
    preferredModels: learnedPreferredModels,
    changed: learnedPreferredModels.some((model, index) => model !== preferredModels[index]),
  }
}

function partText(part: unknown): string {
  if (!part || typeof part !== 'object') return ''
  if (!('type' in part) || part.type !== 'text') return ''
  return 'text' in part && typeof part.text === 'string' ? part.text : ''
}

function messageText(message: CoreMessage): string {
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content)) return message.content.map(partText).filter(Boolean).join(' ')
  return ''
}

function messageHasImage(message: CoreMessage): boolean {
  if (!Array.isArray(message.content)) return false
  return message.content.some((part) => {
    if (!part || typeof part !== 'object') return false
    return 'type' in part && part.type === 'image'
  })
}

function getLastUserMessage(messages: CoreMessage[]): CoreMessage | undefined {
  return [...messages].reverse().find((message) => message.role === 'user')
}

function matchedIntentCount(text: string): number {
  return [CODING_RE, REASONING_RE, CREATIVE_RE, RESEARCH_RE].filter((pattern) => pattern.test(text))
    .length
}

function confidenceForMatchedIntent(text: string, baseConfidence: number): number {
  if (matchedIntentCount(text) > 1) return 0.56
  return baseConfidence
}

function chooseRule(messages: CoreMessage[]): RoutingRule {
  const lastUserMessage = getLastUserMessage(messages)
  const text = lastUserMessage ? messageText(lastUserMessage).toLowerCase() : ''

  if (lastUserMessage && messageHasImage(lastUserMessage)) {
    return {
      taskType: 'vision',
      reason: 'the request included an image that needed visual understanding',
      preferredModels: ['gpt-4o', DEFAULT_AUTO_MODEL],
      confidence: 0.92,
      temperature: 0.4,
      maxTokens: 2048,
    }
  }

  if (CODING_RE.test(text)) {
    return {
      taskType: 'coding',
      reason: 'this looked like a coding or debugging task',
      preferredModels: ['gpt-4o-mini', 'claude-sonnet-4-6', DEFAULT_AUTO_MODEL],
      confidence: confidenceForMatchedIntent(text, 0.88),
      temperature: 0.3,
      maxTokens: 3072,
    }
  }

  if (REASONING_RE.test(text)) {
    return {
      taskType: 'reasoning',
      reason: 'this needed deeper reasoning and planning',
      preferredModels: ['claude-sonnet-4-6', 'gpt-4o', DEFAULT_AUTO_MODEL],
      confidence: confidenceForMatchedIntent(text, 0.84),
      temperature: 0.4,
      maxTokens: 3072,
    }
  }

  if (CREATIVE_RE.test(text)) {
    return {
      taskType: 'creative',
      reason: 'this was a creative writing task',
      preferredModels: ['claude-sonnet-4-6', 'gpt-4o', DEFAULT_AUTO_MODEL],
      confidence: confidenceForMatchedIntent(text, 0.84),
      temperature: 0.8,
      maxTokens: 3072,
    }
  }

  if (RESEARCH_RE.test(text)) {
    return {
      taskType: 'research',
      reason: 'this was an explanation or research-style task',
      preferredModels: ['gpt-4o', 'claude-sonnet-4-6', DEFAULT_AUTO_MODEL],
      confidence: confidenceForMatchedIntent(text, 0.82),
      temperature: 0.5,
      maxTokens: 3072,
    }
  }

  const isVagueGeneral =
    VAGUE_GENERAL_RE.test(text) && !GREETING_RE.test(text) && !GREETING_WORD_RE.test(text)

  return {
    taskType: 'general',
    reason: isVagueGeneral
      ? 'the request was broad enough to benefit from a second opinion'
      : 'this was a fast general task',
    preferredModels: [FAST_GENERAL_MODEL, 'gpt-4o-mini', 'claude-haiku-4-5', DEFAULT_AUTO_MODEL],
    confidence: isVagueGeneral ? 0.52 : 0.83,
    temperature: 0.7,
    maxTokens: 2048,
  }
}

function resolveManualModel(model: string): string {
  return MODEL_ALIASES[model] ?? model
}

export function labelForModel(model: string): string {
  return MODEL_LABELS[model] ?? model
}

export function resolveModelDecision(
  requestedModel: string | undefined,
  messages: CoreMessage[],
  env: EnvLike = process.env,
  options: RoutingOptions = {}
): ModelDecision {
  if (requestedModel && requestedModel !== 'auto' && requestedModel !== CONSENSUS_MODEL) {
    const model = resolveManualModel(requestedModel)
    return {
      requestedModel,
      model,
      modelLabel: labelForModel(model),
      candidateModels: [model],
      candidateLabels: [labelForModel(model)],
      taskType: 'manual',
      reason: `you selected ${labelForModel(model)}`,
      confidence: 1,
      isAuto: false,
      usedFallback: false,
      temperature: 0.7,
      maxTokens: 2048,
    }
  }

  const rule = chooseRule(messages)
  const learnedRouting = applyLearningToPreferredModels(
    rule.preferredModels,
    rule.taskType,
    options.learning
  )
  const picked = pickConfiguredModel(learnedRouting.preferredModels, env)
  const isExplicitConsensus = requestedModel === CONSENSUS_MODEL
  const shouldCompareCandidates =
    isExplicitConsensus || rule.confidence < AUTO_CONSENSUS_CONFIDENCE_THRESHOLD
  const candidateModels = pickConfiguredModels(
    learnedRouting.preferredModels,
    env,
    shouldCompareCandidates ? 2 : 1
  )
  let reason = picked.usedFallback
    ? `${rule.reason} and it was the best configured fallback`
    : rule.reason
  if (learnedRouting.changed) {
    reason = `${reason}; recent feedback adjusted ${rule.taskType} routing toward ${labelForModel(picked.model)}`
  }

  return {
    requestedModel: requestedModel ?? 'auto',
    model: picked.model,
    modelLabel: labelForModel(picked.model),
    candidateModels,
    candidateLabels: candidateModels.map(labelForModel),
    taskType: rule.taskType,
    reason,
    confidence: rule.confidence,
    isAuto: true,
    usedFallback: picked.usedFallback,
    temperature: rule.temperature,
    maxTokens: rule.maxTokens,
  }
}

export function shouldUseConsensus(decision: ModelDecision): boolean {
  if (decision.candidateModels.length < 2) return false
  if (decision.requestedModel === CONSENSUS_MODEL) return true
  return decision.isAuto && decision.confidence < AUTO_CONSENSUS_CONFIDENCE_THRESHOLD
}

export function formatModelDecision(decision: ModelDecision): string {
  if (shouldUseConsensus(decision) && decision.candidateLabels.length >= 2) {
    return `Aion compared ${decision.candidateLabels[0]} and ${decision.candidateLabels[1]} because ${decision.reason}.`
  }

  return `Aion used ${decision.modelLabel} because ${decision.reason}.`
}
