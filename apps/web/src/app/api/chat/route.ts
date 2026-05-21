import type { NextRequest } from 'next/server'

import {
  AIProviderError,
  inferProvider,
  stream,
  type CoreMessage,
  type GenerationResult,
} from '@/lib/ai'
import { ConsensusRunError, runTop2Consensus } from '@/lib/ai/consensus'
import { getModelDecision } from '@/lib/ai/orchestrator'
import { shouldUseConsensus, type ModelDecision } from '@/lib/ai/routing'
import {
  BillingGateError,
  finalizeBillingReservation,
  prepareChatBilling,
  refundBillingReservation,
  type CreditReservation,
} from '@/lib/billing'
import {
  createChatPersistenceContext,
  getLastUserMessage,
  persistAssistantMessage,
  persistModelDecision,
  persistModelRuns,
  persistUserMessage,
  titleFromUserMessage,
  type ChatPersistenceContext,
  type ModelDecisionLatencySummary,
  type ModelRunLog,
} from '@/lib/chat-persistence'
import { clientAppFromHeaders } from '@/lib/client-app'
import {
  extractAndStoreMemories,
  formatMemoryContext,
  retrieveRelevantMemories,
} from '@/lib/memory'
import { enhancePromptForModel } from '@/lib/prompt-enhancer'

export const runtime = 'nodejs'

const SYSTEM_PROMPT = `You are Aion Mind, a premium AI assistant powered by multiple AI models.
Aion Mind sits above individual AI providers and chooses the strongest available model path for the user's task.

Be helpful, concise, and thoughtful. Use markdown formatting for code, lists, and structure when appropriate.`

interface ChatRequestBody {
  messages?: CoreMessage[]
  model?: string
  conversationId?: string
  userMessageId?: string
  assistantMessageId?: string
}

interface RequestLatencyContext {
  requestStartedAt: number
  routingLatencyMs: number
  memoryLatencyMs: number
}

function isValidMessages(value: unknown): value is CoreMessage[] {
  return Array.isArray(value) && value.length > 0
}

function makeDataStreamTextPart(text: string): string {
  return `0:${JSON.stringify(text)}\n`
}

function makeDataStreamKeepAlivePart(): string {
  return ':\n'
}

function makeDataStreamFinishPart(result: GenerationResult): string {
  return `e:${JSON.stringify({
    isContinued: false,
    finishReason: result.finishReason,
    usage: {
      promptTokens: result.usage.inputTokens,
      completionTokens: result.usage.outputTokens,
    },
  })}\n`
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'AbortError' || error.message.toLowerCase().includes('aborted'))
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function streamErrorText(error: unknown): string {
  const message = errorMessage(error)
  if (
    message.includes('429') ||
    message.toLowerCase().includes('quota') ||
    message.toLowerCase().includes('rate')
  ) {
    return 'Rate limit reached. Wait a moment and try again.'
  }
  if (
    message.toLowerCase().includes('api key') ||
    message.toLowerCase().includes('not configured')
  ) {
    return message
  }
  return `I could not get a response from the selected AI provider. ${message}`
}

function maxRunLatency(runs: ModelRunLog[], role: 'candidate' | 'judge'): number | null {
  const latencies = runs
    .filter((run) => run.role === role)
    .map((run) => run.latencyMs ?? run.result?.latencyMs)
    .filter((latency): latency is number => typeof latency === 'number')

  return latencies.length > 0 ? Math.max(...latencies) : null
}

function latencySummary(
  context: RequestLatencyContext,
  params: {
    modelLatencyMs: number | null
    judgeLatencyMs?: number | null
  }
): ModelDecisionLatencySummary {
  return {
    routingLatencyMs: context.routingLatencyMs,
    memoryLatencyMs: context.memoryLatencyMs,
    modelLatencyMs: params.modelLatencyMs,
    judgeLatencyMs: params.judgeLatencyMs ?? null,
    totalLatencyMs: Date.now() - context.requestStartedAt,
  }
}

function stoppedText(content: string): string {
  const trimmed = content.trimEnd()
  return `${trimmed}${trimmed ? '\n\n' : ''}Generation stopped.`
}

function stoppedResult(req: Parameters<typeof stream>[0], text: string): GenerationResult {
  return {
    text,
    usage: { inputTokens: 0, outputTokens: 0 },
    finishReason: 'stopped',
    provider: inferProvider(req.model),
    model: req.model,
    costUsdMicros: 0,
  }
}

function errorResult(req: Parameters<typeof stream>[0], text: string): GenerationResult {
  return {
    text,
    usage: { inputTokens: 0, outputTokens: 0 },
    finishReason: 'error',
    provider: inferProvider(req.model),
    model: req.model,
    costUsdMicros: 0,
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

function simpleLocalReplyFor(message: CoreMessage | null): string | null {
  const text = message ? messageText(message).trim().toLowerCase() : ''
  if (!text) return null

  if (/^(hi|hello|hey|yo|namaste)[!.?\s]*$/i.test(text)) {
    return 'Hello! How can I help you today?'
  }

  if (/^(thanks|thank you|ok|okay)[!.?\s]*$/i.test(text)) {
    return "You're welcome. What would you like to work on next?"
  }

  return null
}

function localReplyResult(decision: ModelDecision, text: string): GenerationResult {
  return {
    text,
    usage: { inputTokens: 0, outputTokens: 0 },
    finishReason: 'stop',
    provider: inferProvider(decision.model),
    model: decision.model,
    costUsdMicros: 0,
    latencyMs: 0,
  }
}

function toStaticDataStreamResponse(params: {
  text: string
  decision: ModelDecision
  persistence: ChatPersistenceContext | null
  routingSource: string
  latencyContext: RequestLatencyContext
  assistantClientMessageId?: string
}): Response {
  const encoder = new TextEncoder()

  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        const result = localReplyResult(params.decision, params.text)
        controller.enqueue(encoder.encode(makeDataStreamTextPart(params.text)))
        controller.enqueue(encoder.encode(makeDataStreamFinishPart(result)))

        const assistantMessageId = await persistAssistantMessage(params.persistence, {
          content: params.text,
          result,
          mode: params.decision.taskType,
          ...(params.assistantClientMessageId
            ? { clientMessageId: params.assistantClientMessageId }
            : {}),
        })
        const modelDecisionId = await persistModelDecision(params.persistence, {
          decision: params.decision,
          assistantMessageId,
          routingSource: params.routingSource,
          latency: latencySummary(params.latencyContext, {
            modelLatencyMs: 0,
          }),
        })
        await persistModelRuns(params.persistence, {
          modelDecisionId,
          assistantMessageId,
          runs: [
            {
              role: 'candidate',
              status: 'success',
              model: params.decision.model,
              selected: true,
              result,
              latencyMs: 0,
            },
          ],
        })

        controller.close()
      },
    }),
    {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Content-Type-Options': 'nosniff',
      },
    }
  )
}

async function persistStoppedAssistant(params: {
  req: Parameters<typeof stream>[0]
  decision: ModelDecision
  persistence: ChatPersistenceContext | null
  routingSource: string
  latencyContext: RequestLatencyContext
  reservation: CreditReservation | null
  assistantClientMessageId?: string
  content: string
  latencyMs?: number
}): Promise<void> {
  const content = stoppedText(params.content)
  const result = stoppedResult(params.req, content)
  const assistantMessageId = await persistAssistantMessage(params.persistence, {
    content,
    result,
    mode: params.decision.taskType,
    ...(params.assistantClientMessageId
      ? { clientMessageId: params.assistantClientMessageId }
      : {}),
  })

  const modelDecisionId = await persistModelDecision(params.persistence, {
    decision: params.decision,
    assistantMessageId,
    routingSource: params.routingSource,
    latency: latencySummary(params.latencyContext, {
      modelLatencyMs: params.latencyMs ?? null,
    }),
  })
  await persistModelRuns(params.persistence, {
    modelDecisionId,
    assistantMessageId,
    runs: [
      {
        role: 'candidate',
        status: 'stopped',
        model: params.req.model,
        selected: true,
        result,
        latencyMs: params.latencyMs,
      },
    ],
  })
  await refundBillingReservation(params.reservation)
}

function toDataStreamResponse(
  req: Parameters<typeof stream>[0],
  decision: ModelDecision,
  persistence: ChatPersistenceContext | null,
  routingSource: string,
  latencyContext: RequestLatencyContext,
  reservation: CreditReservation | null,
  assistantClientMessageId?: string
): Response {
  const encoder = new TextEncoder()

  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        let assistantText = ''
        let finalResult: GenerationResult | null = null
        const streamStart = Date.now()
        try {
          controller.enqueue(encoder.encode(makeDataStreamKeepAlivePart()))

          for await (const chunk of stream(req)) {
            if (chunk.type === 'text-delta') {
              assistantText += chunk.textDelta
              controller.enqueue(encoder.encode(makeDataStreamTextPart(chunk.textDelta)))
            } else {
              finalResult = chunk.result
              controller.enqueue(encoder.encode(makeDataStreamFinishPart(chunk.result)))
            }
          }

          if (finalResult) {
            const assistantMessageId = await persistAssistantMessage(persistence, {
              content: assistantText,
              result: finalResult,
              mode: decision.taskType,
              ...(assistantClientMessageId ? { clientMessageId: assistantClientMessageId } : {}),
            })
            const modelDecisionId = await persistModelDecision(persistence, {
              decision,
              assistantMessageId,
              routingSource,
              latency: latencySummary(latencyContext, {
                modelLatencyMs: finalResult.latencyMs ?? Date.now() - streamStart,
              }),
            })
            await persistModelRuns(persistence, {
              modelDecisionId,
              assistantMessageId,
              runs: [
                {
                  role: 'candidate',
                  status: 'success',
                  model: finalResult.model,
                  selected: true,
                  result: finalResult,
                  latencyMs: finalResult.latencyMs,
                },
              ],
            })
            await finalizeBillingReservation(reservation, finalResult.costUsdMicros)
            await extractAndStoreMemories({
              context: persistence,
              userMessage: getLastUserMessage(req.messages),
            })
          }

          controller.close()
        } catch (error) {
          if (req.abortSignal?.aborted || isAbortError(error)) {
            await persistStoppedAssistant({
              req,
              decision,
              persistence,
              routingSource,
              latencyContext,
              reservation,
              ...(assistantClientMessageId ? { assistantClientMessageId } : {}),
              content: assistantText,
              latencyMs: Date.now() - streamStart,
            })
            try {
              controller.close()
            } catch {
              // The browser may already have closed the stream after a user stop.
            }
            return
          }
          const friendlyError = streamErrorText(error)
          console.warn('[/api/chat] stream error:', friendlyError)
          const result = errorResult(req, friendlyError)
          controller.enqueue(encoder.encode(makeDataStreamTextPart(friendlyError)))
          controller.enqueue(encoder.encode(makeDataStreamFinishPart(result)))
          const assistantMessageId = await persistAssistantMessage(persistence, {
            content: friendlyError,
            result,
            mode: decision.taskType,
            isError: true,
            ...(assistantClientMessageId ? { clientMessageId: assistantClientMessageId } : {}),
          })
          const modelDecisionId = await persistModelDecision(persistence, {
            decision,
            assistantMessageId,
            routingSource,
            latency: latencySummary(latencyContext, {
              modelLatencyMs: Date.now() - streamStart,
            }),
          })
          await persistModelRuns(persistence, {
            modelDecisionId,
            assistantMessageId,
            runs: [
              {
                role: 'candidate',
                status: 'error',
                model: req.model,
                errorMessage: errorMessage(error),
                latencyMs: Date.now() - streamStart,
              },
            ],
          })
          await refundBillingReservation(reservation)
          controller.close()
        }
      },
    }),
    {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Content-Type-Options': 'nosniff',
      },
    }
  )
}

function toConsensusDataStreamResponse(
  req: Parameters<typeof stream>[0],
  decision: ModelDecision,
  persistence: ChatPersistenceContext | null,
  routingSource: string,
  latencyContext: RequestLatencyContext,
  reservation: CreditReservation | null,
  assistantClientMessageId?: string
): Response {
  const encoder = new TextEncoder()

  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        let assistantText = ''
        const consensusStart = Date.now()
        try {
          controller.enqueue(encoder.encode(makeDataStreamKeepAlivePart()))

          const consensus = await runTop2Consensus(req, decision)
          if (req.abortSignal?.aborted) {
            await persistStoppedAssistant({
              req,
              decision,
              persistence,
              routingSource,
              latencyContext,
              reservation,
              ...(assistantClientMessageId ? { assistantClientMessageId } : {}),
              content: assistantText,
              latencyMs: Date.now() - consensusStart,
            })
            controller.close()
            return
          }
          assistantText += consensus.text
          controller.enqueue(encoder.encode(makeDataStreamTextPart(consensus.text)))
          controller.enqueue(encoder.encode(makeDataStreamFinishPart(consensus.result)))

          const assistantMessageId = await persistAssistantMessage(persistence, {
            content: consensus.text,
            result: consensus.result,
            mode: decision.taskType,
            ...(assistantClientMessageId ? { clientMessageId: assistantClientMessageId } : {}),
          })
          const modelDecisionId = await persistModelDecision(persistence, {
            decision,
            assistantMessageId,
            routingSource,
            consensus,
            latency: latencySummary(latencyContext, {
              modelLatencyMs: maxRunLatency(consensus.runs, 'candidate'),
              judgeLatencyMs: maxRunLatency(consensus.runs, 'judge'),
            }),
          })
          await persistModelRuns(persistence, {
            modelDecisionId,
            assistantMessageId,
            runs: consensus.runs,
          })
          await finalizeBillingReservation(reservation, consensus.result.costUsdMicros)
          await extractAndStoreMemories({
            context: persistence,
            userMessage: getLastUserMessage(req.messages),
          })

          controller.close()
        } catch (error) {
          if (req.abortSignal?.aborted || isAbortError(error)) {
            await persistStoppedAssistant({
              req,
              decision,
              persistence,
              routingSource,
              latencyContext,
              reservation,
              ...(assistantClientMessageId ? { assistantClientMessageId } : {}),
              content: assistantText,
              latencyMs: Date.now() - consensusStart,
            })
            try {
              controller.close()
            } catch {
              // The browser may already have closed the stream after a user stop.
            }
            return
          }
          const message = error instanceof Error ? error.message : 'Consensus failed.'
          const friendlyError = `Unable to complete consensus mode: ${message}`
          console.warn('[/api/chat] consensus error:', friendlyError)
          const result = errorResult(req, friendlyError)
          controller.enqueue(encoder.encode(makeDataStreamTextPart(friendlyError)))
          controller.enqueue(encoder.encode(makeDataStreamFinishPart(result)))
          const assistantMessageId = await persistAssistantMessage(persistence, {
            content: friendlyError,
            result,
            mode: decision.taskType,
            isError: true,
            ...(assistantClientMessageId ? { clientMessageId: assistantClientMessageId } : {}),
          })
          const modelDecisionId = await persistModelDecision(persistence, {
            decision,
            assistantMessageId,
            routingSource,
            latency: latencySummary(latencyContext, {
              modelLatencyMs:
                error instanceof ConsensusRunError
                  ? maxRunLatency(error.runs, 'candidate')
                  : Date.now() - consensusStart,
              judgeLatencyMs:
                error instanceof ConsensusRunError ? maxRunLatency(error.runs, 'judge') : null,
            }),
          })
          const fallbackRuns: ModelRunLog[] =
            error instanceof ConsensusRunError
              ? error.runs
              : [
                  {
                    role: 'judge',
                    status: 'error',
                    model: req.model,
                    errorMessage: errorMessage(error),
                    latencyMs: Date.now() - consensusStart,
                  },
                ]
          await persistModelRuns(persistence, {
            modelDecisionId,
            assistantMessageId,
            runs: fallbackRuns,
          })
          await refundBillingReservation(reservation)
          controller.close()
        }
      },
    }),
    {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Content-Type-Options': 'nosniff',
      },
    }
  )
}

function errorResponse(error: unknown): Response {
  const message = error instanceof Error ? error.message : String(error)
  console.error('[/api/chat] error:', message)

  if (error instanceof BillingGateError) {
    return new Response(error.message, { status: error.status })
  }
  if (error instanceof AIProviderError && error.retryable) {
    return new Response('Provider is temporarily unavailable. Wait a moment and try again.', {
      status: 503,
    })
  }
  if (
    message.includes('429') ||
    message.toLowerCase().includes('quota') ||
    message.toLowerCase().includes('rate')
  ) {
    return new Response('Rate limit reached. Wait a moment and try again.', { status: 429 })
  }
  if (
    message.toLowerCase().includes('api key') ||
    message.toLowerCase().includes('not configured')
  ) {
    return new Response(message, { status: 500 })
  }

  return new Response(message, { status: 500 })
}

export async function POST(req: NextRequest) {
  const requestStartedAt = Date.now()
  let body: ChatRequestBody

  try {
    body = (await req.json()) as ChatRequestBody
  } catch {
    return new Response('Invalid request body', { status: 400 })
  }

  if (!isValidMessages(body.messages)) {
    return new Response('Invalid request body', { status: 400 })
  }

  try {
    const clientApp = clientAppFromHeaders(req.headers)
    const requestId = crypto.randomUUID()
    const currentUserMessage = getLastUserMessage(body.messages)
    if (!currentUserMessage) {
      return new Response('A user message is required.', { status: 400 })
    }

    const routingStartedAt = Date.now()
    const { decision: initialDecision, source: routingSource } = await getModelDecision({
      requestedModel: body.model,
      messages: body.messages,
    })
    const routingLatencyMs = Date.now() - routingStartedAt

    try {
      inferProvider(initialDecision.model)
    } catch {
      return new Response(
        `Model "${body.model ?? initialDecision.model}" is not wired to Aion Mind yet.`,
        { status: 400 }
      )
    }

    const persistence = await createChatPersistenceContext({
      conversationId: body.conversationId ?? '',
      mode: initialDecision.taskType,
      title: titleFromUserMessage(currentUserMessage),
      clientApp,
    })
    await persistUserMessage(persistence, currentUserMessage, body.userMessageId)
    const memoryStartedAt = Date.now()
    const memories = await retrieveRelevantMemories({
      context: persistence,
      userMessage: currentUserMessage,
    })
    const memoryContext = formatMemoryContext(memories)
    const memoryLatencyMs = Date.now() - memoryStartedAt
    const latencyContext: RequestLatencyContext = {
      requestStartedAt,
      routingLatencyMs,
      memoryLatencyMs,
    }
    const localReply = simpleLocalReplyFor(currentUserMessage)
    if (localReply) {
      return toStaticDataStreamResponse({
        text: localReply,
        decision: initialDecision,
        persistence,
        routingSource,
        latencyContext,
        ...(body.assistantMessageId ? { assistantClientMessageId: body.assistantMessageId } : {}),
      })
    }

    const billing = await prepareChatBilling({
      context: persistence,
      decision: initialDecision,
      requestedConsensus: shouldUseConsensus(initialDecision),
      messages: body.messages,
      requestId,
    })
    const decision = billing.decision
    const promptEnhancement = enhancePromptForModel({ messages: body.messages })

    const generationRequest = {
      messages: body.messages,
      model: decision.model,
      system: [SYSTEM_PROMPT, memoryContext, promptEnhancement.systemContext]
        .filter(Boolean)
        .join('\n\n'),
      temperature: decision.temperature,
      maxTokens: decision.maxTokens,
      userId: persistence?.userId ?? 'anonymous',
      conversationId: body.conversationId ?? 'default',
      idempotencyKey: requestId,
      abortSignal: req.signal,
    }

    if (billing.useConsensus) {
      return toConsensusDataStreamResponse(
        generationRequest,
        decision,
        persistence,
        routingSource,
        latencyContext,
        billing.reservation,
        body.assistantMessageId
      )
    }

    return toDataStreamResponse(
      generationRequest,
      decision,
      persistence,
      routingSource,
      latencyContext,
      billing.reservation,
      body.assistantMessageId
    )
  } catch (error) {
    return errorResponse(error)
  }
}
