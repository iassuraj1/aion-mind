import type { MessageAttachment } from '@/stores/chat-store'

type ApiTextPart = { type: 'text'; text: string }
type ApiImagePart = { type: 'image'; image: string; mimeType: string }
type ApiFilePart = { type: 'file'; data: string; mimeType: string; filename: string }

export type ApiContentPart = ApiTextPart | ApiImagePart | ApiFilePart

const MAX_TEXT_ATTACHMENT_CHARS = 60_000
const TEXT_ATTACHMENT_TYPES = new Set([
  'application/json',
  'application/xml',
  'application/x-ndjson',
  'text/csv',
  'text/html',
  'text/markdown',
  'text/plain',
  'text/xml',
])

const TEXT_ATTACHMENT_NAME_RE = /\.(csv|css|html|js|json|jsx|log|md|py|sql|ts|tsx|txt|xml)$/i

function attachmentBase64(attachment: MessageAttachment): string {
  return attachment.dataUrl.split(',')[1] ?? ''
}

function isTextAttachment(attachment: MessageAttachment): boolean {
  return (
    attachment.type.startsWith('text/') ||
    TEXT_ATTACHMENT_TYPES.has(attachment.type) ||
    TEXT_ATTACHMENT_NAME_RE.test(attachment.name)
  )
}

function decodeBase64Text(base64: string): string | null {
  try {
    const binary = globalThis.atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return new TextDecoder().decode(bytes)
  } catch {
    return null
  }
}

function truncateAttachmentText(text: string): string {
  if (text.length <= MAX_TEXT_ATTACHMENT_CHARS) return text
  return `${text.slice(0, MAX_TEXT_ATTACHMENT_CHARS)}\n\n[File text truncated before sending to model.]`
}

export function attachmentToApiParts(attachment: MessageAttachment): ApiContentPart[] {
  const base64 = attachmentBase64(attachment)
  if (!base64) return []

  if (attachment.type.startsWith('image/')) {
    return [{ type: 'image', image: base64, mimeType: attachment.type }]
  }

  if (isTextAttachment(attachment)) {
    const decodedText = decodeBase64Text(base64)
    if (decodedText?.trim()) {
      return [
        {
          type: 'text',
          text: [
            `Attached file: ${attachment.name}`,
            `MIME type: ${attachment.type || 'text/plain'}`,
            '',
            truncateAttachmentText(decodedText),
          ].join('\n'),
        },
      ]
    }
  }

  return [
    {
      type: 'file',
      data: base64,
      mimeType: attachment.type || 'application/octet-stream',
      filename: attachment.name,
    },
  ]
}

export function buildMessageContentForApi(
  text: string,
  attachments: MessageAttachment[] | undefined
): string | ApiContentPart[] {
  const parts: ApiContentPart[] = []
  if (text) parts.push({ type: 'text', text })

  for (const attachment of attachments ?? []) {
    parts.push(...attachmentToApiParts(attachment))
  }

  if (parts.length === 0) return text
  if (parts.length === 1 && parts[0]?.type === 'text' && !attachments?.length) return text
  return parts
}
