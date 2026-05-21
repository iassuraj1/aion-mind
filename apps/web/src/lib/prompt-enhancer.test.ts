import { describe, expect, it } from 'vitest'

import { enhancePromptForModel } from './prompt-enhancer'
import type { CoreMessage } from './ai/types'

describe('prompt enhancer', () => {
  it('adds file-reading guidance for vague file prompts with file parts', () => {
    const messages: CoreMessage[] = [
      {
        role: 'user',
        content: [
          { type: 'text', text: 'read this file' },
          {
            type: 'file',
            filename: 'AI Model API Pricing.pdf',
            mimeType: 'application/pdf',
            data: 'JVBERi0xLjc=',
          },
        ],
      },
    ]

    const enhancement = enhancePromptForModel({ messages })

    expect(enhancement.applied).toEqual(['attachment-task'])
    expect(enhancement.systemContext).toContain('AI Model API Pricing.pdf')
    expect(enhancement.systemContext).toContain('Treat vague phrases like "this file"')
    expect(enhancement.systemContext).toContain('inspect it directly')
  })

  it('tells the model to use attached text as file contents', () => {
    const messages: CoreMessage[] = [
      {
        role: 'user',
        content: [
          { type: 'text', text: 'summarize this' },
          {
            type: 'text',
            text: 'Attached file: notes.md\nMIME type: text/markdown\n\n# Plan\nShip memory V1.',
          },
        ],
      },
    ]

    const enhancement = enhancePromptForModel({ messages })

    expect(enhancement.applied).toEqual(['attachment-task'])
    expect(enhancement.systemContext).toContain('notes.md')
    expect(enhancement.systemContext).toContain('read that text as the file contents')
  })

  it('does not pretend a missing file exists', () => {
    const enhancement = enhancePromptForModel({
      messages: [{ role: 'user', content: 'read this file' }],
    })

    expect(enhancement.applied).toEqual(['missing-attachment'])
    expect(enhancement.systemContext).toContain('no attachment is present')
    expect(enhancement.systemContext).toContain('Do not pretend')
  })

  it('adds context-resolution guidance for short vague prompts', () => {
    const enhancement = enhancePromptForModel({
      messages: [{ role: 'user', content: 'do it' }],
    })

    expect(enhancement.applied).toEqual(['vague-context'])
    expect(enhancement.systemContext).toContain('short contextual reference')
  })

  it('does nothing for clear prompts without attachments', () => {
    const enhancement = enhancePromptForModel({
      messages: [{ role: 'user', content: 'Explain how PostgreSQL row level security works.' }],
    })

    expect(enhancement).toEqual({ systemContext: '', applied: [] })
  })
})
