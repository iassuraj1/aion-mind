'use client'

import { ArrowUp, FileText, Image, Mic, MicOff, Plus, Square, Video } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { useChatStore } from '@/stores/chat-store'
import type { AttachedFile } from './file-preview'
import { FilePreviewChips } from './file-preview'
import { ModelPicker } from './model-picker'

interface ComposerProps {
  conversationId: string
  onSend: (text: string, files: AttachedFile[]) => void
  onStop: () => void
}

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean
  readonly length: number
  [index: number]: SpeechRecognitionAlternativeLike | undefined
}

interface SpeechRecognitionResultListLike {
  readonly length: number
  [index: number]: SpeechRecognitionResultLike | undefined
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number
  readonly results: SpeechRecognitionResultListLike
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor
  webkitSpeechRecognition?: SpeechRecognitionConstructor
}

const MAX_IMAGE_MB = 10
const MAX_FILE_MB = 20
const MAX_VIDEO_MB = 50

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const speechWindow = window as SpeechRecognitionWindow
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null
}

function resizeTextareaElement(textarea: HTMLTextAreaElement) {
  textarea.style.height = 'auto'
  textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`
}

function joinBaseAndSpokenText(baseText: string, spokenText: string) {
  const cleanSpoken = spokenText.trim()
  if (!cleanSpoken) return baseText
  if (!baseText.trim()) return cleanSpoken
  return `${baseText}${/\s$/.test(baseText) ? '' : ' '}${cleanSpoken}`
}

function joinSpokenSegments(...segments: string[]) {
  return segments
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join(' ')
}

function releaseSpeechRecognition(recognition: SpeechRecognitionLike) {
  recognition.onstart = null
  recognition.onresult = null
  recognition.onerror = null
  recognition.onend = null
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

async function processFile(file: File): Promise<AttachedFile | null> {
  const isImage = file.type.startsWith('image/')
  const isVideo = file.type.startsWith('video/')
  const maxMb = isImage ? MAX_IMAGE_MB : isVideo ? MAX_VIDEO_MB : MAX_FILE_MB
  if (file.size > maxMb * 1024 * 1024) {
    alert(`"${file.name}" exceeds the ${maxMb} MB limit.`)
    return null
  }
  const dataUrl = await readAsDataUrl(file)
  return {
    id: Math.random().toString(36).slice(2),
    name: file.name,
    type: file.type,
    size: file.size,
    dataUrl,
  }
}

// ── + menu ────────────────────────────────────────────────────────────────────

const UPLOAD_ACTIONS = [
  {
    key: 'image',
    icon: <Image className="h-4 w-4" />,
    label: 'Photo / Image',
    hint: 'JPG, PNG, WEBP, GIF — max 10 MB',
    accept: 'image/*',
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
  },
  {
    key: 'file',
    icon: <FileText className="h-4 w-4" />,
    label: 'Document / File',
    hint: 'PDF, TXT, CSV, JSON, MD — max 20 MB',
    accept: '.pdf,.txt,.csv,.json,.md,.docx,.xlsx',
    color: 'text-orange-400',
    bg: 'bg-orange-500/10',
  },
  {
    key: 'video',
    icon: <Video className="h-4 w-4" />,
    label: 'Video',
    hint: 'MP4, MOV, WEBM — max 50 MB',
    accept: 'video/*',
    color: 'text-violet-400',
    bg: 'bg-violet-500/10',
  },
]

function PlusMenu({ onFileSelected }: { onFileSelected: (files: File[]) => void }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [currentAccept, setCurrentAccept] = useState('*')

  // Close on outside click
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  function handleActionClick(accept: string) {
    setCurrentAccept(accept)
    setOpen(false)
    // tiny delay so accept attr updates before click
    setTimeout(() => inputRef.current?.click(), 10)
  }

  return (
    <div ref={menuRef} className="relative">
      {/* + button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Attach file, image or video"
        className={cn(
          'flex h-7 w-7 items-center justify-center rounded-lg border transition-all',
          open
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border/50 bg-muted/30 text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground'
        )}
      >
        <Plus className={cn('h-4 w-4 transition-transform duration-200', open && 'rotate-45')} />
      </button>

      {/* Dropdown menu — opens upward */}
      {open && (
        <div className="border-border bg-background absolute bottom-full left-0 z-50 mb-2 w-64 overflow-hidden rounded-xl border shadow-2xl shadow-black/40">
          <div className="border-border/40 border-b px-4 py-2.5">
            <p className="text-foreground/80 text-xs font-semibold">Attach to message</p>
          </div>

          <div className="p-1.5">
            {UPLOAD_ACTIONS.map((action) => (
              <button
                key={action.key}
                onClick={() => handleActionClick(action.accept)}
                className="hover:bg-muted/50 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors"
              >
                <div
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                    action.bg,
                    action.color
                  )}
                >
                  {action.icon}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{action.label}</p>
                  <p className="text-muted-foreground text-[11px]">{action.hint}</p>
                </div>
              </button>
            ))}
          </div>

          <div className="border-border/40 text-muted-foreground/60 border-t px-4 py-2 text-[11px]">
            You can also paste or drag &amp; drop images
          </div>
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={currentAccept}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onFileSelected(Array.from(e.target.files))
          e.target.value = ''
        }}
      />
    </div>
  )
}

// ── Composer ──────────────────────────────────────────────────────────────────

export function Composer({ conversationId, onSend, onStop }: ComposerProps) {
  const isStreaming = useChatStore((s) => s.isStreaming)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const isStreamingRef = useRef(isStreaming)
  const voiceSessionRef = useRef(0)
  const voiceShouldListenRef = useRef(false)
  const voiceRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const voiceBaseTextRef = useRef('')
  const voiceCommittedTextRef = useRef('')
  const voiceInterimTextRef = useRef('')
  const [files, setFiles] = useState<AttachedFile[]>([])
  const [dragging, setDragging] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [voiceSupported, setVoiceSupported] = useState(false)

  const clearVoiceRestartTimer = useCallback(() => {
    if (voiceRestartTimerRef.current === null) return
    clearTimeout(voiceRestartTimerRef.current)
    voiceRestartTimerRef.current = null
  }, [])

  const abortActiveVoiceRecognition = useCallback(() => {
    const recognition = recognitionRef.current
    if (!recognition) return
    releaseSpeechRecognition(recognition)
    try {
      recognition.abort()
    } catch {
      // Ignore browser-specific abort errors while cleaning up recognition.
    }
    recognitionRef.current = null
  }, [])

  useEffect(() => {
    isStreamingRef.current = isStreaming
  }, [isStreaming])

  useEffect(() => {
    setVoiceSupported(getSpeechRecognitionConstructor() !== null)
    return () => {
      voiceShouldListenRef.current = false
      clearVoiceRestartTimer()
      abortActiveVoiceRecognition()
      voiceSessionRef.current += 1
      voiceInterimTextRef.current = ''
    }
  }, [abortActiveVoiceRecognition, clearVoiceRestartTimer])

  useEffect(() => {
    voiceShouldListenRef.current = false
    clearVoiceRestartTimer()
    abortActiveVoiceRecognition()
    voiceSessionRef.current += 1
    voiceInterimTextRef.current = ''
    setIsListening(false)
    textareaRef.current?.focus()
  }, [abortActiveVoiceRecognition, clearVoiceRestartTimer, conversationId])

  useEffect(() => {
    if (!isStreaming) return
    voiceShouldListenRef.current = false
    clearVoiceRestartTimer()
    abortActiveVoiceRecognition()
    voiceSessionRef.current += 1
    voiceInterimTextRef.current = ''
    setIsListening(false)
  }, [abortActiveVoiceRecognition, clearVoiceRestartTimer, isStreaming])

  const addFiles = useCallback(async (incoming: File[]) => {
    const processed = await Promise.all(incoming.map(processFile))
    setFiles((prev) => [...prev, ...(processed.filter(Boolean) as AttachedFile[])])
  }, [])

  const setTextareaValue = useCallback((value: string) => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.value = value
    resizeTextareaElement(textarea)
    textarea.setSelectionRange(value.length, value.length)
  }, [])

  const commitInterimVoiceText = useCallback(() => {
    const interimText = voiceInterimTextRef.current.trim()
    if (!interimText) return

    voiceCommittedTextRef.current = joinSpokenSegments(voiceCommittedTextRef.current, interimText)
    voiceInterimTextRef.current = ''
    setTextareaValue(joinBaseAndSpokenText(voiceBaseTextRef.current, voiceCommittedTextRef.current))
  }, [setTextareaValue])

  const cancelVoiceInput = useCallback(() => {
    voiceShouldListenRef.current = false
    clearVoiceRestartTimer()
    abortActiveVoiceRecognition()
    voiceSessionRef.current += 1
    voiceInterimTextRef.current = ''
    setIsListening(false)
  }, [abortActiveVoiceRecognition, clearVoiceRestartTimer])

  const stopVoiceInput = useCallback(() => {
    voiceShouldListenRef.current = false
    clearVoiceRestartTimer()

    const recognition = recognitionRef.current
    if (!recognition) {
      commitInterimVoiceText()
      setIsListening(false)
      textareaRef.current?.focus()
      return
    }

    try {
      recognition.stop()
    } catch {
      commitInterimVoiceText()
      abortActiveVoiceRecognition()
      setIsListening(false)
    }

    textareaRef.current?.focus()
  }, [abortActiveVoiceRecognition, clearVoiceRestartTimer, commitInterimVoiceText])

  const startVoiceInput = useCallback(
    (options: { preserveTranscript?: boolean } = {}) => {
      const Recognition = getSpeechRecognitionConstructor()
      const textarea = textareaRef.current
      if (!Recognition || !textarea || isStreamingRef.current) return

      clearVoiceRestartTimer()
      const shouldPreserveTranscript =
        options.preserveTranscript === true && voiceShouldListenRef.current

      const previousRecognition = recognitionRef.current
      if (previousRecognition) {
        releaseSpeechRecognition(previousRecognition)
        try {
          previousRecognition.abort()
        } catch {
          // Ignore stale recognition instances while starting a new one.
        }
        recognitionRef.current = null
      }

      if (!shouldPreserveTranscript) {
        voiceSessionRef.current += 1
        voiceBaseTextRef.current = textarea.value.trimEnd()
        voiceCommittedTextRef.current = ''
        voiceInterimTextRef.current = ''
      }

      const sessionId = voiceSessionRef.current
      voiceShouldListenRef.current = true

      const recognition = new Recognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = navigator.language || 'en-US'

      recognition.onstart = () => {
        if (voiceSessionRef.current !== sessionId || !voiceShouldListenRef.current) return
        setIsListening(true)
      }

      recognition.onresult = (event) => {
        if (voiceSessionRef.current !== sessionId) return
        let finalTranscript = ''
        let interimTranscript = ''

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          const transcript = result?.[0]?.transcript ?? ''
          if (result?.isFinal) {
            finalTranscript += transcript
          } else {
            interimTranscript += transcript
          }
        }

        if (finalTranscript.trim()) {
          voiceCommittedTextRef.current = joinSpokenSegments(
            voiceCommittedTextRef.current,
            finalTranscript
          )
        }

        voiceInterimTextRef.current = interimTranscript.trim()
        const spokenText = joinSpokenSegments(
          voiceCommittedTextRef.current,
          voiceInterimTextRef.current
        )

        setTextareaValue(joinBaseAndSpokenText(voiceBaseTextRef.current, spokenText))
      }

      recognition.onerror = (event) => {
        if (voiceSessionRef.current !== sessionId) return
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          voiceShouldListenRef.current = false
          clearVoiceRestartTimer()
          alert('Microphone permission is required for voice input.')
          setIsListening(false)
          return
        }

        if (event.error === 'audio-capture') {
          voiceShouldListenRef.current = false
          clearVoiceRestartTimer()
          alert('No microphone was detected for voice input.')
          setIsListening(false)
        }
      }

      recognition.onend = () => {
        if (voiceSessionRef.current !== sessionId) return

        commitInterimVoiceText()
        releaseSpeechRecognition(recognition)
        if (recognitionRef.current === recognition) recognitionRef.current = null

        if (!voiceShouldListenRef.current || isStreamingRef.current) {
          setIsListening(false)
          return
        }

        setIsListening(true)
        voiceRestartTimerRef.current = setTimeout(() => {
          voiceRestartTimerRef.current = null
          if (!voiceShouldListenRef.current || isStreamingRef.current) {
            setIsListening(false)
            return
          }
          if (!recognitionRef.current) startVoiceInput({ preserveTranscript: true })
        }, 180)
      }

      recognitionRef.current = recognition
      try {
        recognition.start()
        setIsListening(true)
        textarea.focus()
      } catch {
        voiceShouldListenRef.current = false
        releaseSpeechRecognition(recognition)
        recognitionRef.current = null
        setIsListening(false)
        if (!shouldPreserveTranscript) alert('Voice input could not be started.')
      }
    },
    [clearVoiceRestartTimer, commitInterimVoiceText, setTextareaValue]
  )

  const toggleVoiceInput = useCallback(() => {
    if (isListening) {
      stopVoiceInput()
      return
    }
    startVoiceInput()
  }, [isListening, startVoiceInput, stopVoiceInput])

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  function submit() {
    const text = textareaRef.current?.value.trim() ?? ''
    if (isListening || recognitionRef.current) cancelVoiceInput()
    if ((!text && files.length === 0) || isStreaming) return
    if (textareaRef.current) {
      textareaRef.current.value = ''
      textareaRef.current.style.height = 'auto'
    }
    onSend(text, files)
    setFiles([])
  }

  function autoResize() {
    const el = textareaRef.current
    if (!el) return
    resizeTextareaElement(el)
  }

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent) => {
      const imgs = Array.from(e.clipboardData.items)
        .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
        .map((i) => i.getAsFile())
        .filter(Boolean) as File[]
      if (imgs.length) {
        e.preventDefault()
        await addFiles(imgs)
      }
    },
    [addFiles]
  )

  return (
    <div
      className="border-border/40 bg-background/80 border-t px-3 py-3 backdrop-blur-sm"
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={async (e) => {
        e.preventDefault()
        setDragging(false)
        await addFiles(Array.from(e.dataTransfer.files))
      }}
    >
      <div
        className={cn(
          'bg-muted/30 flex flex-col rounded-2xl border shadow-sm transition-colors',
          dragging
            ? 'border-primary bg-primary/5 border-dashed'
            : 'border-border/60 focus-within:border-border focus-within:shadow-md'
        )}
      >
        {/* File previews */}
        {files.length > 0 && (
          <FilePreviewChips
            files={files}
            onRemove={(id) => setFiles((p) => p.filter((f) => f.id !== id))}
          />
        )}

        {/* Drop hint overlay */}
        {dragging ? (
          <div className="text-primary flex items-center justify-center py-8 text-sm font-medium">
            Drop here to attach
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            rows={1}
            placeholder={files.length ? 'Add a message (optional)…' : 'Message Aion Mind…'}
            disabled={isStreaming}
            onInput={autoResize}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            className="text-foreground placeholder:text-muted-foreground/50 w-full resize-none bg-transparent px-4 pb-2 pt-3 text-sm leading-relaxed focus:outline-none disabled:cursor-not-allowed"
            style={{ maxHeight: '200px' }}
          />
        )}

        {/* Bottom bar — left: model + plus  |  right: send */}
        <div className="flex items-center justify-between px-3 pb-3 pt-1">
          <div className="flex items-center gap-2">
            {/* Model picker */}
            <ModelPicker />

            <div className="bg-border/50 h-4 w-px" />

            {/* + upload button */}
            <PlusMenu onFileSelected={addFiles} />

            {/* Voice input button */}
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={isStreaming || !voiceSupported}
              title={
                voiceSupported
                  ? isListening
                    ? 'Stop voice input'
                    : 'Start voice input'
                  : 'Voice input is not supported in this browser'
              }
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              className={cn(
                'relative flex h-7 w-7 items-center justify-center rounded-lg border transition-all',
                isListening
                  ? 'border-red-500/50 bg-red-500/10 text-red-400 shadow-sm shadow-red-500/20'
                  : 'border-border/50 bg-muted/30 text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground',
                (isStreaming || !voiceSupported) && 'cursor-not-allowed opacity-40'
              )}
            >
              {isListening && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-red-400" />
              )}
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            {/* File count badge */}
            {files.length > 0 && (
              <span className="bg-primary text-primary-foreground flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold">
                {files.length}
              </span>
            )}
          </div>

          {/* Send / stop button */}
          <button
            type="button"
            onClick={isStreaming ? onStop : submit}
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all',
              isStreaming
                ? 'bg-red-500 text-white hover:bg-red-500/90 active:scale-95'
                : 'bg-primary text-primary-foreground hover:opacity-90 active:scale-95'
            )}
            title={isStreaming ? 'Stop generating' : 'Send (Enter)'}
            aria-label={isStreaming ? 'Stop generating' : 'Send message'}
          >
            {isStreaming ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <p className="text-muted-foreground/30 mt-1.5 text-center text-[11px]">
        Enter to send · Shift+Enter for newline · Paste or drag &amp; drop images
      </p>
    </div>
  )
}
