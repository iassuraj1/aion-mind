import { describe, expect, it } from 'vitest'

import { isImageGenerationPrompt, normalizeImagePrompt } from './image-generation'

describe('image generation prompt detection', () => {
  it('detects direct image creation requests', () => {
    expect(isImageGenerationPrompt('create an image of a futuristic workspace')).toBe(true)
    expect(isImageGenerationPrompt('Generate a poster for Aion Mind')).toBe(true)
    expect(isImageGenerationPrompt('draw pixel art of a small robot')).toBe(true)
  })

  it('does not treat ordinary image analysis as generation', () => {
    expect(isImageGenerationPrompt('what is in this image?')).toBe(false)
    expect(isImageGenerationPrompt('summarize this pricing document')).toBe(false)
  })

  it('normalizes empty prompts', () => {
    expect(normalizeImagePrompt('  ')).toBe('Create a high quality image.')
  })
})
