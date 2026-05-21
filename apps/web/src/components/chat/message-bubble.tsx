'use client'

import { Check, Copy, Loader2, ThumbsDown, ThumbsUp } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import remarkGfm from 'remark-gfm'
import { useState, type ReactNode } from 'react'

import { cn } from '@/lib/utils'
import { useChatStore } from '@/stores/chat-store'
import type { Message } from '@/stores/chat-store'

export function MessageBubble({
  message,
  conversationId,
}: {
  message: Message
  conversationId: string
}) {
  const isUser = message.role === 'user'
  const setMessageFeedback = useChatStore((s) => s.setMessageFeedback)
  const [feedbackSaveState, setFeedbackSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'local' | 'error'
  >('idle')

  async function submitFeedback(rating: 'up' | 'down') {
    setMessageFeedback(conversationId, message.id, rating)
    setFeedbackSaveState('saving')

    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          messageId: message.id,
          rating,
        }),
      })

      if (response.status === 202) {
        setFeedbackSaveState('local')
        return
      }

      if (!response.ok) throw new Error(await response.text())
      setFeedbackSaveState('saved')
    } catch {
      setFeedbackSaveState('error')
      // Keep the local signal; persistence is best-effort for feedback.
    }
  }

  function feedbackTitle(label: string) {
    if (feedbackSaveState === 'saving') return 'Saving feedback'
    if (feedbackSaveState === 'saved') return 'Feedback saved'
    if (feedbackSaveState === 'local') return 'Saved locally; sync after sign in'
    if (feedbackSaveState === 'error') return 'Feedback could not be saved'
    return label
  }

  return (
    <div className={cn('group flex gap-3', isUser && 'flex-row-reverse')}>
      {/* Avatar */}
      <div
        className={cn(
          'mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
          isUser
            ? 'bg-primary text-primary-foreground'
            : 'border-border/50 bg-muted text-primary border'
        )}
      >
        {isUser ? 'U' : '✦'}
      </div>

      {/* Content */}
      <div className={cn('flex max-w-[80%] flex-col gap-1.5', isUser && 'items-end')}>
        {isUser ? (
          // User messages — show attachments + text bubble
          <div className="flex flex-col items-end gap-1.5">
            {/* Image attachments */}
            {message.attachments
              ?.filter((a) => a.type.startsWith('image/'))
              .map((att) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={att.id}
                  src={att.dataUrl}
                  alt={att.name}
                  className="max-h-60 max-w-xs rounded-2xl rounded-tr-sm object-cover shadow-md"
                />
              ))}
            {/* Non-image file chips */}
            {message.attachments
              ?.filter((a) => !a.type.startsWith('image/'))
              .map((att) => (
                <div
                  key={att.id}
                  className="border-border/50 bg-muted/40 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
                >
                  <span className="text-muted-foreground">📄</span>
                  <span className="truncate font-medium">{att.name}</span>
                </div>
              ))}
            {/* Text bubble */}
            {message.content && (
              <div className="bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm">
                <p className="whitespace-pre-wrap">{message.content}</p>
              </div>
            )}
          </div>
        ) : (
          // Assistant messages — full markdown
          <div className="w-full">
            {message.isStreaming ? (
              <StreamingContent text={message.content} />
            ) : (
              <MarkdownContent text={message.content} />
            )}
          </div>
        )}

        {/* Copy + feedback controls for assistant messages */}
        {!isUser && !message.isStreaming && message.content && (
          <div
            className={cn(
              'flex items-center gap-1 transition-all group-hover:opacity-100',
              message.feedback ? 'opacity-100' : 'opacity-0'
            )}
          >
            <CopyButton text={message.content} />
            <FeedbackButton
              label={feedbackTitle('Good answer')}
              active={message.feedback === 'up'}
              disabled={feedbackSaveState === 'saving'}
              onClick={() => void submitFeedback('up')}
            >
              <ThumbsUp className="h-3 w-3" />
            </FeedbackButton>
            <FeedbackButton
              label={feedbackTitle('Poor answer')}
              active={message.feedback === 'down'}
              disabled={feedbackSaveState === 'saving'}
              onClick={() => void submitFeedback('down')}
            >
              <ThumbsDown className="h-3 w-3" />
            </FeedbackButton>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Streaming (plain text with cursor) ───────────────────────────────────────

function StreamingContent({ text }: { text: string }) {
  if (!text.trim()) {
    return (
      <div
        aria-live="polite"
        className="bg-muted/40 text-muted-foreground flex items-center gap-2 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed"
      >
        <Loader2 className="text-primary/70 h-4 w-4 animate-spin" />
        <span className="text-foreground/80 font-medium">Processing</span>
        <span className="flex items-center gap-0.5" aria-hidden="true">
          <span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:-0.2s]" />
          <span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:-0.1s]" />
          <span className="h-1 w-1 animate-bounce rounded-full bg-current" />
        </span>
      </div>
    )
  }

  return (
    <div className="bg-muted/40 text-foreground rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed">
      <span className="whitespace-pre-wrap">{text}</span>
      <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-current align-middle opacity-60" />
    </div>
  )
}

// ── Full markdown renderer ────────────────────────────────────────────────────

function MarkdownContent({ text }: { text: string }) {
  return (
    <div className="prose-aion bg-muted/40 text-foreground w-full rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Code blocks
          code({ node, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className ?? '')
            const isBlock = match !== null || String(children).includes('\n')
            const codeText = String(children).replace(/\n$/, '')

            if (isBlock) {
              return <CodeBlock language={match?.[1] ?? 'text'} code={codeText} />
            }
            // Inline code
            return (
              <code
                className="bg-muted text-foreground/90 ring-border/50 rounded px-1.5 py-0.5 font-mono text-[13px] ring-1"
                {...props}
              >
                {children}
              </code>
            )
          },

          // Headings
          h1: ({ children }) => (
            <h1 className="mb-3 mt-4 text-xl font-bold first:mt-0">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2 mt-4 text-lg font-semibold first:mt-0">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-1.5 mt-3 text-base font-semibold first:mt-0">{children}</h3>
          ),

          // Paragraph
          p: ({ children }) => <p className="mb-3 leading-7 last:mb-0">{children}</p>,

          // Lists
          ul: ({ children }) => (
            <ul className="mb-3 ml-4 list-disc space-y-1 last:mb-0">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 ml-4 list-decimal space-y-1 last:mb-0">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-7">{children}</li>,

          // Blockquote
          blockquote: ({ children }) => (
            <blockquote className="border-primary/40 text-muted-foreground my-3 border-l-2 pl-4 italic">
              {children}
            </blockquote>
          ),

          // Horizontal rule
          hr: () => <hr className="border-border/40 my-4" />,

          // Strong / em
          strong: ({ children }) => (
            <strong className="text-foreground font-semibold">{children}</strong>
          ),
          em: ({ children }) => <em className="text-foreground/80 italic">{children}</em>,

          // Table
          table: ({ children }) => (
            <div className="border-border my-3 overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-muted/60">{children}</thead>,
          th: ({ children }) => <th className="px-3 py-2 text-left font-semibold">{children}</th>,
          td: ({ children }) => <td className="border-border/40 border-t px-3 py-2">{children}</td>,

          // Links
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline underline-offset-2 hover:opacity-80"
            >
              {children}
            </a>
          ),

          // Generated images
          img: ({ src, alt }) => {
            // eslint-disable-next-line @next/next/no-img-element
            return (
              <img
                src={src ?? ''}
                alt={alt ?? 'Generated image'}
                className="border-border/50 my-3 max-h-[28rem] max-w-full rounded-xl border object-contain shadow-md"
              />
            )
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}

// ── Code block with copy button + language label ──────────────────────────────

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="border-border/50 my-3 overflow-hidden rounded-xl border bg-[#1e1e2e] first:mt-0 last:mb-0">
      {/* Header bar */}
      <div className="border-border/30 flex items-center justify-between border-b bg-[#181825] px-4 py-2">
        <span className="text-muted-foreground/60 font-mono text-[11px] font-semibold uppercase tracking-wide">
          {language}
        </span>
        <button
          onClick={copy}
          className="text-muted-foreground/60 hover:bg-muted/20 hover:text-foreground flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium transition-colors"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>

      {/* Code */}
      <SyntaxHighlighter
        language={language}
        style={oneDark}
        customStyle={{
          margin: 0,
          padding: '1rem',
          background: 'transparent',
          fontSize: '13px',
          lineHeight: '1.6',
        }}
        codeTagProps={{ style: { fontFamily: 'var(--font-geist-mono), monospace' } }}
        showLineNumbers={code.split('\n').length > 5}
        lineNumberStyle={{ color: '#45475a', minWidth: '2.5em' }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  )
}

// ── Copy button for full message ──────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      onClick={copy}
      className="text-muted-foreground/50 hover:bg-muted hover:text-muted-foreground flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] transition-all"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3" /> Copied
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" /> Copy message
        </>
      )}
    </button>
  )
}

function FeedbackButton({
  active,
  children,
  label,
  disabled,
  onClick,
}: {
  active: boolean
  children: ReactNode
  disabled?: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        'text-muted-foreground/50 hover:bg-muted hover:text-muted-foreground flex h-5 w-5 items-center justify-center rounded transition-all',
        active && 'bg-primary/10 text-primary opacity-100',
        disabled && 'cursor-wait opacity-60'
      )}
    >
      {children}
    </button>
  )
}
