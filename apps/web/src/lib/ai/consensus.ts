import { inferProvider } from './pricing'
import {
  DEFAULT_AUTO_MODEL,
  isModelConfigured,
  labelForModel,
  type EnvLike,
  type ModelDecision,
} from './routing'
import type { CoreMessage, GenerationRequest, GenerationResult, TokenUsage } from './types'

type GenerateFn = (req: GenerationRequest) => Promise<GenerationResult>

interface ConsensusCandidate {
  model: string
  modelLabel: string
  result: GenerationResult
}

export interface ConsensusRunLog {
  role: 'candidate' | 'judge'
  status: 'success' | 'error'
  model: string
  selected?: boolean
  result?: GenerationResult
  errorMessage?: string
  latencyMs?: number
}

export interface ConsensusJudge {
  model: string
  modelLabel: string
  selectedModel: string
  selectedModelLabel: string
  rationale: string
  confidence: number
  usedFallback: boolean
}

export interface ConsensusResult {
  text: string
  result: GenerationResult
  candidates: ConsensusCandidate[]
  judge: ConsensusJudge
  runs: ConsensusRunLog[]
}

interface ParsedJudgeResponse {
  selectedModel?: string
  rationale?: string
  confidence?: number
  finalAnswer?: string
}

export class ConsensusRunError extends Error {
  readonly name = 'ConsensusRunError'

  constructor(
    message: string,
    public readonly runs: ConsensusRunLog[]
  ) {
    super(message)
  }
}

const EVALUATOR_SYSTEM_PROMPT = `You are Aion Mind's judge/evaluator.
Compare the candidate answers and return one final answer for the user.

Judge by:
- correctness and directness
- completeness without unnecessary length
- usefulness for the user's exact request
- safety and clarity

Return strict JSON only with:
{
  "selectedModel": "candidate model id",
  "confidence": 0.0,
  "rationale": "short reason",
  "finalAnswer": "the final answer to show the user"
}`

function messagePartText(part: unknown): string {
  if (!part || typeof part !== 'object') return ''
  if (!('type' in part) || part.type !== 'text') return ''
  return 'text' in part && typeof part.text === 'string' ? part.text : ''
}

function messageText(message: CoreMessage): string {
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content))
    return message.content.map(messagePartText).filter(Boolean).join(' ')
  return ''
}

function latestUserPrompt(messages: CoreMessage[]): string {
  const userMessage = [...messages].reverse().find((message) => message.role === 'user')
  return userMessage ? messageText(userMessage) : 'No user prompt provided.'
}

function sumUsage(results: GenerationResult[]): TokenUsage {
  return results.reduce<TokenUsage>(
    (usage, result) => ({
      inputTokens: usage.inputTokens + result.usage.inputTokens,
      outputTokens: usage.outputTokens + result.usage.outputTokens,
    }),
    { inputTokens: 0, outputTokens: 0 }
  )
}

function sumCost(results: GenerationResult[]): number {
  return results.reduce((total, result) => total + result.costUsdMicros, 0)
}

function stripJsonFence(text: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  if (fenced?.[1]) return fenced[1].trim()

  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start >= 0 && end > start) return text.slice(start, end + 1)
  return text
}

function parseJudgeResponse(text: string): ParsedJudgeResponse | null {
  try {
    const parsed = JSON.parse(stripJsonFence(text)) as ParsedJudgeResponse
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function chooseEvaluatorModel(decision: ModelDecision, env: EnvLike): string {
  const candidates = [
    DEFAULT_AUTO_MODEL,
    'gpt-4o-mini',
    'claude-haiku-4-5',
    ...decision.candidateModels,
  ]

  return candidates.find((model) => isModelConfigured(model, env)) ?? decision.model
}

function buildEvaluatorMessages(
  req: GenerationRequest,
  candidates: ConsensusCandidate[]
): CoreMessage[] {
  const candidateBlocks = candidates
    .map(
      (candidate, index) =>
        `Candidate ${index + 1}: ${candidate.modelLabel} (${candidate.model})\n${candidate.result.text}`
    )
    .join('\n\n---\n\n')

  return [
    {
      role: 'user',
      content: [
        `User request:\n${latestUserPrompt(req.messages)}`,
        `Candidate answers:\n${candidateBlocks}`,
        'Return strict JSON only. The finalAnswer must be ready to show directly to the user.',
      ].join('\n\n'),
    },
  ]
}

function heuristicWinner(candidates: ConsensusCandidate[]): ConsensusCandidate {
  return (
    [...candidates].sort((a, b) => b.result.text.trim().length - a.result.text.trim().length)[0] ??
    candidates[0]!
  )
}

function makeAggregateResult(
  text: string,
  model: string,
  results: GenerationResult[]
): GenerationResult {
  const usage = sumUsage(results)
  return {
    text,
    usage,
    finishReason: 'stop',
    provider: inferProvider(model),
    model,
    costUsdMicros: sumCost(results),
  }
}

async function generateCandidate(
  req: GenerationRequest,
  model: string,
  index: number,
  generateFn: GenerateFn
): Promise<{ candidate?: ConsensusCandidate; run: ConsensusRunLog }> {
  const start = Date.now()

  try {
    const result = await generateFn({
      ...req,
      model,
      idempotencyKey: `${req.idempotencyKey}:candidate:${index + 1}`,
    })
    const latencyMs = result.latencyMs ?? Date.now() - start
    const resultWithLatency = { ...result, latencyMs }

    return {
      candidate: {
        model,
        modelLabel: labelForModel(model),
        result: resultWithLatency,
      },
      run: {
        role: 'candidate',
        status: 'success',
        model,
        result: resultWithLatency,
        latencyMs,
      },
    }
  } catch (error) {
    return {
      run: {
        role: 'candidate',
        status: 'error',
        model,
        errorMessage: errorMessage(error),
        latencyMs: Date.now() - start,
      },
    }
  }
}

export async function runTop2Consensus(
  req: GenerationRequest,
  decision: ModelDecision,
  options: { env?: EnvLike; generateFn?: GenerateFn } = {}
): Promise<ConsensusResult> {
  const generateFn = options.generateFn ?? (await import('./index')).generate
  const env = options.env ?? process.env
  const candidateModels = decision.candidateModels.slice(0, 2)

  if (candidateModels.length === 0) {
    throw new Error('No consensus candidates were available.')
  }

  const candidateRuns = await Promise.all(
    candidateModels.map((model, index) => generateCandidate(req, model, index, generateFn))
  )

  const candidates = candidateRuns
    .map((entry) => entry.candidate)
    .filter((candidate): candidate is ConsensusCandidate => Boolean(candidate))

  if (candidates.length === 0) {
    throw new ConsensusRunError(
      'All consensus candidates failed.',
      candidateRuns.map((entry) => entry.run)
    )
  }

  if (candidates.length === 1) {
    const onlyCandidate = candidates[0]!
    const runs = candidateRuns.map((entry) => ({
      ...entry.run,
      selected: entry.run.status === 'success' && entry.run.model === onlyCandidate.model,
    }))

    return {
      text: onlyCandidate.result.text,
      result: onlyCandidate.result,
      candidates,
      runs,
      judge: {
        model: onlyCandidate.model,
        modelLabel: onlyCandidate.modelLabel,
        selectedModel: onlyCandidate.model,
        selectedModelLabel: onlyCandidate.modelLabel,
        rationale: 'Only one consensus candidate completed successfully.',
        confidence: 1,
        usedFallback: true,
      },
    }
  }

  const evaluatorModel = chooseEvaluatorModel(decision, env)
  const judgeStart = Date.now()

  try {
    const judgeResult = await generateFn({
      ...req,
      messages: buildEvaluatorMessages(req, candidates),
      model: evaluatorModel,
      system: EVALUATOR_SYSTEM_PROMPT,
      temperature: 0.1,
      maxTokens: Math.min(req.maxTokens ?? 2048, 2048),
      idempotencyKey: `${req.idempotencyKey}:judge`,
    })
    const judgeLatencyMs = judgeResult.latencyMs ?? Date.now() - judgeStart
    const judgeResultWithLatency = { ...judgeResult, latencyMs: judgeLatencyMs }

    const parsed = parseJudgeResponse(judgeResultWithLatency.text)
    const selected =
      candidates.find((candidate) => candidate.model === parsed?.selectedModel) ??
      heuristicWinner(candidates)
    const finalAnswer = parsed?.finalAnswer?.trim() || selected.result.text
    const allResults = [...candidates.map((candidate) => candidate.result), judgeResultWithLatency]
    const runs: ConsensusRunLog[] = [
      ...candidateRuns.map((entry) => ({
        ...entry.run,
        selected: entry.run.status === 'success' && entry.run.model === selected.model,
      })),
      {
        role: 'judge',
        status: 'success',
        model: evaluatorModel,
        result: judgeResultWithLatency,
        latencyMs: judgeLatencyMs,
      },
    ]

    return {
      text: finalAnswer,
      result: makeAggregateResult(finalAnswer, evaluatorModel, allResults),
      candidates,
      runs,
      judge: {
        model: evaluatorModel,
        modelLabel: labelForModel(evaluatorModel),
        selectedModel: selected.model,
        selectedModelLabel: selected.modelLabel,
        rationale:
          parsed?.rationale?.trim() || 'The evaluator selected the strongest candidate answer.',
        confidence: typeof parsed?.confidence === 'number' ? parsed.confidence : 0.7,
        usedFallback: false,
      },
    }
  } catch (error) {
    const selected = heuristicWinner(candidates)
    const runs: ConsensusRunLog[] = [
      ...candidateRuns.map((entry) => ({
        ...entry.run,
        selected: entry.run.status === 'success' && entry.run.model === selected.model,
      })),
      {
        role: 'judge',
        status: 'error',
        model: evaluatorModel,
        errorMessage: errorMessage(error),
        latencyMs: Date.now() - judgeStart,
      },
    ]

    return {
      text: selected.result.text,
      result: makeAggregateResult(
        selected.result.text,
        selected.model,
        candidates.map((candidate) => candidate.result)
      ),
      candidates,
      runs,
      judge: {
        model: evaluatorModel,
        modelLabel: labelForModel(evaluatorModel),
        selectedModel: selected.model,
        selectedModelLabel: selected.modelLabel,
        rationale:
          'The evaluator was unavailable, so Aion chose the most complete candidate answer.',
        confidence: 0.55,
        usedFallback: true,
      },
    }
  }
}

export function formatJudgeDecision(consensus: ConsensusResult): string {
  const verb = consensus.judge.usedFallback ? 'fell back to' : 'selected'
  return `Judge: ${consensus.judge.modelLabel} ${verb} ${consensus.judge.selectedModelLabel} (${Math.round(consensus.judge.confidence * 100)}% confidence).`
}
