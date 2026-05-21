'use client'

import { useCallback, useEffect, useRef } from 'react'

import { buildMessageContentForApi } from '@/lib/chat-attachments'
import { isImageGenerationPrompt, normalizeImagePrompt } from '@/lib/image-generation'
import type { Message } from '@/stores/chat-store'
import { useChatStore } from '@/stores/chat-store'
import { useSettingsStore } from '@/stores/settings-store'
import { Composer } from './composer'
import type { AttachedFile } from './file-preview'
import { MessageList } from './message-list'

interface ChatViewProps {
  conversationId: string
  initialPrompt?: string
}

interface ImageGenerationResponse {
  ok: boolean
  prompt?: string
  image?: {
    dataUrl: string
    mimeType: string
  }
  model?: string
  error?: string
}

const CHAT_RESPONSE_TIMEOUT_MS = 60_000

function parseDataStreamChunk(chunk: string): { text: string; tokens?: number } {
  let text = ''
  let tokens: number | undefined
  for (const line of chunk.split('\n').filter(Boolean)) {
    if (line.startsWith('0:')) {
      try {
        text += JSON.parse(line.slice(2)) as string
      } catch {
        /* ignore */
      }
    }
    if (line.startsWith('e:')) {
      try {
        const meta = JSON.parse(line.slice(2)) as {
          usage?: { promptTokens: number; completionTokens: number }
        }
        if (meta.usage) tokens = meta.usage.promptTokens + meta.usage.completionTokens
      } catch {
        /* ignore */
      }
    }
  }
  return tokens === undefined ? { text } : { text, tokens }
}

function toApiMessages(messages: Message[]) {
  return messages
    .filter((m) => !m.isStreaming)
    .map((m) => ({
      role: m.role,
      content: buildMessageContentForApi(m.content, m.attachments),
    }))
}

function createMessageId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).slice(2)
}

const sentInitialPromptKeys = new Set<string>()

function abortRequest(controller: AbortController | null, message: string) {
  if (!controller || controller.signal.aborted) return
  try {
    controller.abort(new DOMException(message, 'AbortError'))
  } catch {
    // Some older runtimes may not like custom abort reasons.
    try {
      controller.abort()
    } catch {
      // Ignore cleanup abort errors.
    }
  }
}

export function ChatView({ conversationId, initialPrompt }: ChatViewProps) {
  const addTokensUsed = useSettingsStore((s) => s.addTokensUsed)
  const activeModel = useSettingsStore((s) => s.activeModel)
  const addMessage = useChatStore((s) => s.addMessage)
  const appendStreamDelta = useChatStore((s) => s.appendStreamDelta)
  const finalizeStream = useChatStore((s) => s.finalizeStream)
  const setStreaming = useChatStore((s) => s.setStreaming)
  const getMessages = useChatStore((s) => s.getMessages)
  const abortControllerRef = useRef<AbortController | null>(null)
  const activeSendSourceRef = useRef<'manual' | 'initial' | null>(null)
  const isSendingRef = useRef(false)

  const handleStop = useCallback(() => {
    const controller = abortControllerRef.current
    abortRequest(controller, 'Generation stopped by user.')
  }, [])

  const handleSend = useCallback(
    async (
      text: string,
      files: AttachedFile[] = [],
      options: { source?: 'manual' | 'initial' } = {}
    ) => {
      if (isSendingRef.current) return
      isSendingRef.current = true
      activeSendSourceRef.current = options.source ?? 'manual'

      const convId = conversationId
      const userMsgId = createMessageId()
      const assistantMsgId = createMessageId()
      const abortController = new AbortController()
      let receivedAnyText = false
      let timedOut = false
      let timeoutId: ReturnType<typeof setTimeout> | null = null
      const clearResponseTimeout = () => {
        if (timeoutId === null) return
        clearTimeout(timeoutId)
        timeoutId = null
      }
      const armResponseTimeout = () => {
        clearResponseTimeout()
        timeoutId = setTimeout(() => {
          timedOut = true
          abortRequest(abortController, 'Aion Mind timed out while waiting for the model.')
        }, CHAT_RESPONSE_TIMEOUT_MS)
      }

      abortRequest(abortControllerRef.current, 'Superseded by a newer chat request.')
      abortControllerRef.current = abortController

      const userMessage: Message = {
        id: userMsgId,
        role: 'user',
        content: text,
        createdAt: Date.now(),
        ...(files.length ? { attachments: files } : {}),
      }

      // Add user message (with optional attachments)
      addMessage(convId, userMessage)

      setStreaming(true)
      addMessage(convId, {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        isStreaming: true,
      })

      try {
        armResponseTimeout()

        if (files.length === 0 && isImageGenerationPrompt(text)) {
          const imagePrompt = normalizeImagePrompt(text)
          const response = await fetch('/api/images', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: abortController.signal,
            body: JSON.stringify({ prompt: imagePrompt }),
          })
          const result = (await response.json()) as ImageGenerationResponse

          if (!response.ok || !result.ok || !result.image) {
            throw new Error(result.error ?? `Image generation failed with ${response.status}`)
          }

          receivedAnyText = true
          appendStreamDelta(
            convId,
            assistantMsgId,
            [
              `Generated image${result.model ? ` with ${result.model}` : ''}.`,
              '',
              `![${result.prompt ?? imagePrompt}](${result.image.dataUrl})`,
            ].join('\n')
          )
          return
        }

        const history = toApiMessages(getMessages(convId)).slice(0, -1)
        const lastMsg = {
          role: 'user' as const,
          content: buildMessageContentForApi(text, files),
        }
        const apiMessages = [...history, lastMsg]

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            messages: apiMessages,
            model: activeModel,
            conversationId: convId,
            userMessageId: userMsgId,
            assistantMessageId: assistantMsgId,
          }),
        })

        if (!response.ok || !response.body) {
          const err = await response.text()
          if (response.status === 429)
            throw new Error('Rate limit reached. Wait a moment and try again.')
          throw new Error(err || `API error ${response.status}`)
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let streamBuffer = ''

        const appendParsedStreamText = (raw: string) => {
          const { text: delta, tokens } = parseDataStreamChunk(raw)
          if (delta) {
            receivedAnyText = true
            appendStreamDelta(convId, assistantMsgId, delta)
          }
          if (tokens) addTokensUsed(tokens)
        }

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          armResponseTimeout()

          streamBuffer += decoder.decode(value, { stream: true })
          const lastNewlineIndex = streamBuffer.lastIndexOf('\n')
          if (lastNewlineIndex === -1) {
            continue
          }

          appendParsedStreamText(streamBuffer.slice(0, lastNewlineIndex))
          streamBuffer = streamBuffer.slice(lastNewlineIndex + 1)
        }

        const remainingStreamText = `${streamBuffer}${decoder.decode()}`
        if (remainingStreamText.trim()) {
          appendParsedStreamText(remainingStreamText)
        }

        if (!receivedAnyText) {
          appendStreamDelta(
            convId,
            assistantMsgId,
            'I could not read a response from the model. Please try again.'
          )
        }
      } catch (err) {
        if (abortController.signal.aborted) {
          appendStreamDelta(
            convId,
            assistantMsgId,
            timedOut
              ? `${receivedAnyText ? '\n\n' : ''}The model took too long to respond. Please try again.`
              : `${receivedAnyText ? '\n\n' : ''}Generation stopped.`
          )
        } else {
          const message = err instanceof Error ? err.message : 'Something went wrong'
          appendStreamDelta(convId, assistantMsgId, `Error: ${message}`)
        }
      } finally {
        clearResponseTimeout()
        isSendingRef.current = false
        if (abortControllerRef.current === abortController) {
          abortControllerRef.current = null
          activeSendSourceRef.current = null
        }
        finalizeStream(convId, assistantMsgId)
        window.dispatchEvent(new Event('aion:chat-sync'))
      }
    },
    [
      conversationId,
      addMessage,
      appendStreamDelta,
      finalizeStream,
      setStreaming,
      getMessages,
      activeModel,
      addTokensUsed,
    ]
  )

  useEffect(() => {
    if (!initialPrompt) return
    const promptKey = `${conversationId}:${initialPrompt}`
    if (sentInitialPromptKeys.has(promptKey)) return
    sentInitialPromptKeys.add(promptKey)
    void handleSend(initialPrompt, [], { source: 'initial' })
  }, [handleSend, initialPrompt])

  useEffect(() => {
    return () => {
      if (activeSendSourceRef.current !== 'initial') {
        abortRequest(abortControllerRef.current, 'Chat view was closed.')
      }
      abortControllerRef.current = null
      activeSendSourceRef.current = null
    }
  }, [])

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <MessageList conversationId={conversationId} />
      <Composer conversationId={conversationId} onSend={handleSend} onStop={handleStop} />
    </div>
  )
}
