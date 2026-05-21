import type { CoreMessage } from './ai/types'

interface AttachmentSummary {
  kind: 'file' | 'image' | 'text-file'
  name: string
  mimeType: string
}

export interface PromptEnhancement {
  systemContext: string
  applied: string[]
}

const FILE_REFERENCE_RE =
  /\b(read|analy[sz]e|summari[sz]e|review|explain|extract|parse|scan|inspect|compare|find)\b[\s\S]{0,60}\b(this|the|attached|uploaded)?\s*(file|pdf|document|attachment|image|csv|spreadsheet|report)\b|\b(read|analy[sz]e|summari[sz]e|review|explain|extract|parse|scan|inspect)\s+(this|it)\b/i
const VAGUE_ATTACHMENT_RE =
  /^\s*(read|check|analy[sz]e|summari[sz]e|review|explain|extract|parse|scan|inspect)\s*(this|it|file|document|pdf|attachment)?\s*[.!?]*\s*$/i
const VAGUE_ATTACHMENT_REFERENCE_RE =
  /\b(this|the|attached|uploaded)\s+(file|pdf|document|attachment|image|csv|spreadsheet|report)\b/i
const VAGUE_CONTEXT_RE =
  /^\s*(do it|fix it|make it better|continue|yes|ok|okay|same|that one|this one|check this|what about this)\s*[.!?]*\s*$/i

function partText(part: unknown): string {
  if (!part || typeof part !== 'object') return ''
  if (!('type' in part) || part.type !== 'text') return ''
  return 'text' in part && typeof part.text === 'string' ? part.text : ''
}

function isAttachedTextPart(text: string): boolean {
  return /^Attached file:\s*/i.test(text)
}

function userInstructionText(message: CoreMessage | undefined): string {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content.trim()
  if (!Array.isArray(message.content)) return ''

  return message.content
    .map(partText)
    .filter((text) => text && !isAttachedTextPart(text))
    .join('\n')
    .trim()
}

function getLastUserMessage(messages: CoreMessage[]): CoreMessage | undefined {
  return [...messages].reverse().find((message) => message.role === 'user')
}

function textFileSummary(text: string): AttachmentSummary | null {
  const match = /^Attached file:\s*(.+?)\nMIME type:\s*(.+?)(?:\n|$)/i.exec(text)
  if (!match?.[1]) return null

  return {
    kind: 'text-file',
    name: match[1].trim(),
    mimeType: match[2]?.trim() || 'text/plain',
  }
}

function attachmentSummaries(message: CoreMessage | undefined): AttachmentSummary[] {
  if (!message || !Array.isArray(message.content)) return []

  return message.content.flatMap((part) => {
    if (!part || typeof part !== 'object' || !('type' in part)) return []

    if (part.type === 'text') {
      const summary = textFileSummary(partText(part))
      return summary ? [summary] : []
    }

    if (part.type === 'file') {
      return [
        {
          kind: 'file',
          name:
            'filename' in part && typeof part.filename === 'string'
              ? part.filename
              : 'attached file',
          mimeType:
            'mimeType' in part && typeof part.mimeType === 'string'
              ? part.mimeType
              : 'application/octet-stream',
        },
      ]
    }

    if (part.type === 'image') {
      return [
        {
          kind: 'image',
          name: 'attached image',
          mimeType:
            'mimeType' in part && typeof part.mimeType === 'string' ? part.mimeType : 'image/*',
        },
      ]
    }

    return []
  })
}

function formatAttachments(attachments: AttachmentSummary[]): string {
  return attachments
    .map(
      (attachment, index) =>
        `${index + 1}. ${attachment.name} (${attachment.mimeType}, ${attachment.kind})`
    )
    .join('\n')
}

function buildAttachmentGuidance(instruction: string, attachments: AttachmentSummary[]): string {
  const vagueInstruction =
    !instruction ||
    VAGUE_ATTACHMENT_RE.test(instruction) ||
    VAGUE_ATTACHMENT_REFERENCE_RE.test(instruction)

  return [
    'Prompt enhancer: the latest user request references uploaded/attached content.',
    `Attached content:\n${formatAttachments(attachments)}`,
    vagueInstruction
      ? 'Treat vague phrases like "this file", "it", or "read this" as referring to the attached content.'
      : 'Use the attached content as the primary source whenever it is relevant to the user request.',
    'If an attachment is represented as text beginning with "Attached file:", read that text as the file contents.',
    'If an attachment is represented as a file/image part, inspect it directly when the selected model supports that modality.',
    'If the model cannot access or parse an attachment, say that clearly and ask the user to paste the relevant text or upload a supported file.',
    'When the user does not specify a format, return a concise summary, key details, and any useful next actions.',
  ].join('\n')
}

export function enhancePromptForModel(params: { messages: CoreMessage[] }): PromptEnhancement {
  const latestUserMessage = getLastUserMessage(params.messages)
  const instruction = userInstructionText(latestUserMessage)
  const attachments = attachmentSummaries(latestUserMessage)
  const applied: string[] = []
  const blocks: string[] = []

  if (
    attachments.length > 0 &&
    (FILE_REFERENCE_RE.test(instruction) ||
      VAGUE_ATTACHMENT_RE.test(instruction) ||
      instruction.length < 12)
  ) {
    applied.push('attachment-task')
    blocks.push(buildAttachmentGuidance(instruction, attachments))
  }

  if (attachments.length === 0 && FILE_REFERENCE_RE.test(instruction)) {
    applied.push('missing-attachment')
    blocks.push(
      [
        'Prompt enhancer: the user appears to be asking about a file or attachment, but no attachment is present in the latest message.',
        'Do not pretend to have read a file. Ask the user to upload the file or paste the relevant content, then offer what you can do once it is available.',
      ].join('\n')
    )
  }

  if (attachments.length === 0 && VAGUE_CONTEXT_RE.test(instruction)) {
    applied.push('vague-context')
    blocks.push(
      [
        'Prompt enhancer: the latest user request is a short contextual reference.',
        'Resolve "it", "this", or "do it" using the recent conversation context. State your assumption briefly if needed, and ask a clarification only when the next action is genuinely ambiguous.',
      ].join('\n')
    )
  }

  return {
    systemContext: blocks.join('\n\n'),
    applied,
  }
}
