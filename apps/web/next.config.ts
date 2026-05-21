import type { NextConfig } from 'next'

const allowedDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? '192.168.0.16')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const config: NextConfig = {
  // 'standalone' bundles a minimal Node.js server for production Electron packaging.
  // For web-only deployment, switch to 'export' (static) or remove this line.
  ...(process.env.BUILD_TARGET === 'desktop' ? { output: 'standalone' as const } : {}),

  transpilePackages: ['@aion-mind/ui', '@aion-mind/shared'],

  // Hide the Next.js dev indicator ("N" badge) — it has no purpose in this app
  devIndicators: false,

  // Allows testing the dev server from another device on the LAN.
  allowedDevOrigins,

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.r2.cloudflarestorage.com',
      },
    ],
  },

  // Required for Electron: allow loading from localhost in production
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          // Relax CSP slightly for Electron IPC
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "font-src 'self' data:",
              "connect-src 'self' https: wss:",
            ].join('; '),
          },
        ],
      },
    ]
  },
}

export default config
