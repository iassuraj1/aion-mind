import { calculateCostMicros, inferProvider } from '@/lib/ai/pricing'
import { CONSENSUS_MODEL, type ModelDecision } from '@/lib/ai/routing'
import type { CoreMessage } from '@/lib/ai/types'
import type { ChatPersistenceContext } from '@/lib/chat-persistence'
import {
  finalizeCredits,
  InsufficientCreditsError,
  refundCredits,
  reserveCredits,
  createRawServerClient,
} from '@/lib/db'

export type SubscriptionTier = 'free' | 'pro' | 'studio'

export interface CreditReservation {
  ledgerId: string
  reservedCredits: number
}

export interface BillingPreparation {
  tier: SubscriptionTier
  decision: ModelDecision
  useConsensus: boolean
  reservation: CreditReservation | null
}

export class BillingGateError extends Error {
  constructor(
    message: string,
    public readonly status = 402
  ) {
    super(message)
    this.name = 'BillingGateError'
  }
}

const STUDIO_ONLY_MODELS = new Set(['o1', 'claude-opus-4-7', 'claude-opus-4-6'])

function messagePartSize(part: unknown): number {
  if (!part || typeof part !== 'object') return 0
  if ('text' in part && typeof part.text === 'string') return part.text.length
  if ('data' in part && typeof part.data === 'string') return part.data.length
  return JSON.stringify(part).length
}

function messageContentSize(content: CoreMessage['content']): number {
  if (typeof content === 'string') return content.length
  if (Array.isArray(content))
    return content.reduce((total, part) => total + messagePartSize(part), 0)
  return JSON.stringify(content).length
}

function estimateInputTokens(messages: CoreMessage[]): number {
  const chars = messages.reduce((total, message) => total + messageContentSize(message.content), 0)
  return Math.max(1, Math.ceil(chars / 4))
}

function modelCostEstimate(model: string, inputTokens: number, outputTokens: number): number {
  try {
    return calculateCostMicros(inferProvider(model), model, inputTokens, outputTokens)
  } catch {
    return 0
  }
}

function reserveAmountFromEstimate(estimatedCostMicros: number): number {
  if (estimatedCostMicros <= 0) return 0
  return Math.max(1, Math.ceil(estimatedCostMicros * 1.5))
}

function singleModelDecision(decision: ModelDecision, reasonSuffix: string): ModelDecision {
  return {
    ...decision,
    candidateModels: [decision.model],
    candidateLabels: [decision.modelLabel],
    reason: `${decision.reason}; ${reasonSuffix}`,
  }
}

export function applyPlanGate(params: {
  decision: ModelDecision
  tier: SubscriptionTier
  requestedConsensus: boolean
}): { decision: ModelDecision; useConsensus: boolean } {
  const isExplicitConsensus = params.decision.requestedModel === CONSENSUS_MODEL
  const isStudioOnlyModel = STUDIO_ONLY_MODELS.has(params.decision.model)

  if (isStudioOnlyModel && params.tier !== 'studio') {
    throw new BillingGateError(`${params.decision.modelLabel} is available on the Studio plan.`)
  }

  if (isExplicitConsensus && params.tier !== 'studio') {
    throw new BillingGateError(
      'Manual consensus mode is available on the Studio plan. Use Auto for single-model routing.'
    )
  }

  if (!params.requestedConsensus) {
    return { decision: params.decision, useConsensus: false }
  }

  if (params.tier === 'free') {
    return {
      decision: singleModelDecision(
        params.decision,
        'your current plan uses one model for automatic requests'
      ),
      useConsensus: false,
    }
  }

  return { decision: params.decision, useConsensus: true }
}

export function estimateChatReservationCredits(params: {
  messages: CoreMessage[]
  decision: ModelDecision
  useConsensus: boolean
}): number {
  const inputTokens = estimateInputTokens(params.messages)
  const outputTokens = params.decision.maxTokens
  const candidateModels = params.useConsensus
    ? params.decision.candidateModels.slice(0, 2)
    : [params.decision.model]

  const candidateCost = candidateModels.reduce(
    (total, model) => total + modelCostEstimate(model, inputTokens, outputTokens),
    0
  )
  const judgeCost = params.useConsensus
    ? modelCostEstimate(params.decision.model, inputTokens, Math.min(outputTokens, 2048))
    : 0

  return reserveAmountFromEstimate(candidateCost + judgeCost)
}

async function getSubscriptionTier(
  context: ChatPersistenceContext | null
): Promise<SubscriptionTier> {
  if (!context) return 'free'

  const db = createRawServerClient()
  const { data, error } = await db
    .from('users')
    .select('subscription_tier')
    .eq('id', context.userId)
    .single()

  if (error) {
    console.warn('[/api/chat] failed to read subscription tier; using free gate:', error)
    return 'free'
  }

  const tier = data?.subscription_tier
  return tier === 'pro' || tier === 'studio' ? tier : 'free'
}

async function tryReserveCredits(params: {
  context: ChatPersistenceContext | null
  tier: SubscriptionTier
  amount: number
  requestId: string
}): Promise<CreditReservation | null> {
  if (!params.context || params.tier === 'free' || params.amount <= 0) return null

  const ledgerId = await reserveCredits({
    userId: params.context.userId,
    amount: params.amount,
    referenceId: params.context.conversationId,
    idempotencyKey: `${params.requestId}:reserve:${params.amount}`,
  })

  return {
    ledgerId,
    reservedCredits: params.amount,
  }
}

export async function prepareChatBilling(params: {
  context: ChatPersistenceContext | null
  decision: ModelDecision
  requestedConsensus: boolean
  messages: CoreMessage[]
  requestId: string
}): Promise<BillingPreparation> {
  const tier = await getSubscriptionTier(params.context)
  let gated = applyPlanGate({
    decision: params.decision,
    tier,
    requestedConsensus: params.requestedConsensus,
  })

  let reserveAmount = estimateChatReservationCredits({
    messages: params.messages,
    decision: gated.decision,
    useConsensus: gated.useConsensus,
  })

  try {
    return {
      tier,
      ...gated,
      reservation: await tryReserveCredits({
        context: params.context,
        tier,
        amount: reserveAmount,
        requestId: params.requestId,
      }),
    }
  } catch (error) {
    if (
      error instanceof InsufficientCreditsError &&
      tier === 'pro' &&
      gated.useConsensus &&
      params.decision.requestedModel !== CONSENSUS_MODEL
    ) {
      gated = {
        decision: singleModelDecision(
          params.decision,
          'automatic comparison was skipped because credits were low'
        ),
        useConsensus: false,
      }
      reserveAmount = estimateChatReservationCredits({
        messages: params.messages,
        decision: gated.decision,
        useConsensus: false,
      })

      try {
        return {
          tier,
          ...gated,
          reservation: await tryReserveCredits({
            context: params.context,
            tier,
            amount: reserveAmount,
            requestId: `${params.requestId}:single`,
          }),
        }
      } catch (fallbackError) {
        if (fallbackError instanceof InsufficientCreditsError) {
          throw new BillingGateError(
            'Insufficient credits. Add credits or switch to a lower-cost mode.'
          )
        }
        throw fallbackError
      }
    }

    if (error instanceof InsufficientCreditsError) {
      throw new BillingGateError(
        'Insufficient credits. Add credits or switch to a lower-cost mode.'
      )
    }

    throw error
  }
}

export async function finalizeBillingReservation(
  reservation: CreditReservation | null,
  actualCostCredits: number
): Promise<void> {
  if (!reservation) return

  try {
    await finalizeCredits(
      reservation.ledgerId,
      Math.max(0, Math.min(actualCostCredits, reservation.reservedCredits))
    )
  } catch (error) {
    console.warn('[/api/chat] failed to finalize credits:', error)
  }
}

export async function refundBillingReservation(
  reservation: CreditReservation | null
): Promise<void> {
  if (!reservation) return

  try {
    await refundCredits(reservation.ledgerId)
  } catch (error) {
    console.warn('[/api/chat] failed to refund credits:', error)
  }
}
