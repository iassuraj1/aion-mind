import type { NextConfig } from 'next'

const config: NextConfig = {
  transpilePackages: ['@aion-mind/ui', '@aion-mind/shared'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.r2.cloudflarestorage.com',
      },
    ],
  },
  experimental: {
    // Enable React 19 features
    ppr: false,
  },
}

export default config
