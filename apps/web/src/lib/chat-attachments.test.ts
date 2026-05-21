import { describe, expect, it } from 'vitest'

import { attachmentToApiParts, buildMessageContentForApi } from './chat-attachments'

function dataUrl(mimeType: string, text: string) {
  return `data:${mimeType};base64,${Buffer.from(text).toString('base64')}`
}

describe('chat attachment API conversion', () => {
  it('converts text-like files into text context', () => {
    const parts = attachmentToApiParts({
      id: 'file-1',
      name: 'notes.md',
      type: 'text/markdown',
      size: 12,
      dataUrl: dataUrl('text/markdown', '# Pricing\n\nGemini is fast.'),
    })

    expect(parts).toEqual([
      {
        type: 'text',
        text: 'Attached file: notes.md\nMIME type: text/markdown\n\n# Pricing\n\nGemini is fast.',
      },
    ])
  })

  it('converts PDFs into file parts the model can read', () => {
    const parts = attachmentToApiParts({
      id: 'file-2',
      name: 'AI Model API Pricing.pdf',
      type: 'application/pdf',
      size: 1024,
      dataUrl: dataUrl('application/pdf', '%PDF-1.7 fake content'),
    })

    expect(parts).toEqual([
      {
        type: 'file',
        data: Buffer.from('%PDF-1.7 fake content').toString('base64'),
        mimeType: 'application/pdf',
        filename: 'AI Model API Pricing.pdf',
      },
    ])
  })

  it('keeps user text and attachments in one multi-part message', () => {
    const content = buildMessageContentForApi('read this file', [
      {
        id: 'file-3',
        name: 'data.csv',
        type: 'text/csv',
        size: 12,
        dataUrl: dataUrl('text/csv', 'model,cost\ngemini,1'),
      },
    ])

    expect(content).toEqual([
      { type: 'text', text: 'read this file' },
      {
        type: 'text',
        text: 'Attached file: data.csv\nMIME type: text/csv\n\nmodel,cost\ngemini,1',
      },
    ])
  })
})
