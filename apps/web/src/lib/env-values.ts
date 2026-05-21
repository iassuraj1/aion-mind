export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production'
}

export function isPlaceholderEnvValue(value: string | null | undefined): boolean {
  const trimmed = value?.trim()
  if (!trimmed) return true

  const normalized = trimmed.toLowerCase()
  return (
    normalized === 'placeholder' ||
    normalized.includes('placeholder') ||
    normalized.includes('changeme') ||
    normalized.includes('change-me') ||
    normalized.includes('replace-me') ||
    normalized.includes('your-') ||
    normalized.endsWith('...') ||
    normalized === 'eyj...' ||
    normalized === 'sk-...' ||
    normalized === 'pk_test_...' ||
    normalized === 'pk_live_...' ||
    normalized === 'sk_test_...' ||
    normalized === 'sk_live_...' ||
    normalized === 'whsec_...' ||
    normalized === 'phc_...'
  )
}

export function hasUsableEnvValue(value: string | null | undefined): value is string {
  return !isPlaceholderEnvValue(value)
}
