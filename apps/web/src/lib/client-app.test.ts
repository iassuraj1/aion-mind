import { describe, expect, it } from 'vitest'

import { clientAppFromUserAgent } from './client-app'

describe('client app detection', () => {
  it('detects Electron desktop requests', () => {
    expect(clientAppFromUserAgent('Mozilla/5.0 AionMind Electron/33.0.0')).toBe('desktop')
  })

  it('defaults browser and missing user agents to web', () => {
    expect(clientAppFromUserAgent('Mozilla/5.0 Chrome/125.0.0.0')).toBe('web')
    expect(clientAppFromUserAgent(null)).toBe('web')
  })
})
