const IMAGE_CREATION_RE =
  /\b(create|generate|make|draw|design|render)\b[\s\S]{0,80}\b(image|picture|photo|art|illustration|poster|logo|wallpaper|avatar)\b/i

const IMAGE_STYLE_RE =
  /\b(image|picture|photo|art|illustration|poster|logo|wallpaper|avatar)\b[\s\S]{0,80}\b(of|showing|with|for)\b/i

export function isImageGenerationPrompt(prompt: string): boolean {
  const trimmed = prompt.trim()
  if (trimmed.length < 8) return false

  return IMAGE_CREATION_RE.test(trimmed) || IMAGE_STYLE_RE.test(trimmed)
}

export function normalizeImagePrompt(prompt: string): string {
  const trimmed = prompt.trim()
  return trimmed || 'Create a high quality image.'
}
