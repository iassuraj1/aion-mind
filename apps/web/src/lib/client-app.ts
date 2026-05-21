export type ClientApp = 'web' | 'desktop'

interface HeadersLike {
  get(name: string): string | null
}

export function clientAppFromUserAgent(userAgent: string | null | undefined): ClientApp {
  return userAgent?.toLowerCase().includes('electron') ? 'desktop' : 'web'
}

export function clientAppFromHeaders(headers: HeadersLike): ClientApp {
  return clientAppFromUserAgent(headers.get('user-agent'))
}
