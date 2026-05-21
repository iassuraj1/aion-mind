import { getServerEnv } from '@/lib/env'
import { hasUsableEnvValue } from '@/lib/env-values'

import { getRoutingLearningSignals } from './routing-learning'
import { resolveModelDecision, type EnvLike, type ModelDecision } from './routing'
import type { CoreMessage } from './types'

interface ProviderAvailability {
  anthropic: boolean
  openai: boolean
  google: boolean
  groq: boolean
}

interface OrchestratorDecisionResponse {
  decision: ModelDecision
}

export interface DecisionResult {
  decision: ModelDecision
  source: 'orchestrator' | 'local-fallback'
}

function isFilled(value: string | undefined): boolean {
  return hasUsableEnvValue(value)
}

function envForRouting(): EnvLike {
  const env = getServerEnv()
  return {
    ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
    OPENAI_API_KEY: env.OPENAI_API_KEY,
    GOOGLE_AI_API_KEY: env.GOOGLE_AI_API_KEY,
    GROQ_API_KEY: env.GROQ_API_KEY,
  }
}

function providerAvailability(env: EnvLike): ProviderAvailability {
  return {
    anthropic: isFilled(env.ANTHROPIC_API_KEY),
    openai: isFilled(env.OPENAI_API_KEY),
    google: isFilled(env.GOOGLE_AI_API_KEY),
    groq: isFilled(env.GROQ_API_KEY),
  }
}

function orchestratorErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export async function getModelDecision(params: {
  requestedModel: string | undefined
  messages: CoreMessage[]
}): Promise<DecisionResult> {
  const serverEnv = getServerEnv()
  const routingEnv = envForRouting()
  const learning = await getRoutingLearningSignals()

  try {
    const response = await fetch(`${serverEnv.ORCHESTRATOR_URL}/v1/routing/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-aion-internal-secret': serverEnv.ORCHESTRATOR_SECRET,
      },
      body: JSON.stringify({
        requestedModel: params.requestedModel,
        messages: params.messages,
        providers: providerAvailability(routingEnv),
        learning,
      }),
    })

    if (!response.ok) {
      const hint = response.status === 401 ? ' (ORCHESTRATOR_SECRET mismatch)' : ''
      throw new Error(`orchestrator returned ${response.status}${hint}`)
    }

    const data = (await response.json()) as OrchestratorDecisionResponse
    return { decision: data.decision, source: 'orchestrator' }
  } catch (error) {
    console.warn(
      `[/api/chat] routing orchestrator unavailable; using local fallback: ${orchestratorErrorMessage(error)}`
    )
    return {
      decision: resolveModelDecision(params.requestedModel, params.messages, routingEnv, {
        learning,
      }),
      source: 'local-fallback',
    }
  }
}
