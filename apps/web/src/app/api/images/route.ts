import { createOpenAI } from '@ai-sdk/openai'
import { experimental_generateImage as generateImage } from 'ai'
import type { NextRequest } from 'next/server'

import { getServerEnv } from '@/lib/env'
import { hasUsableEnvValue } from '@/lib/env-values'
import { normalizeImagePrompt } from '@/lib/image-generation'

export const runtime = 'nodejs'

const DEFAULT_IMAGE_MODEL = 'gpt-image-1'
const DEFAULT_IMAGE_SIZE = '1024x1024'

interface ImageRequestBody {
  prompt?: string
  size?: `${number}x${number}`
}

function hasUsableOpenAIKey(value: string | undefined): value is string {
  return hasUsableEnvValue(value)
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export async function POST(req: NextRequest) {
  let body: ImageRequestBody

  try {
    body = (await req.json()) as ImageRequestBody
  } catch {
    return Response.json({ ok: false, error: 'Invalid request body.' }, { status: 400 })
  }

  const prompt = normalizeImagePrompt(body.prompt ?? '')
  if (prompt.length < 8) {
    return Response.json({ ok: false, error: 'Image prompt is too short.' }, { status: 400 })
  }

  try {
    const env = getServerEnv()
    if (!hasUsableOpenAIKey(env.OPENAI_API_KEY)) {
      return Response.json(
        {
          ok: false,
          error: 'Image generation requires a real OPENAI_API_KEY in apps/web/.env.local.',
        },
        { status: 500 }
      )
    }

    const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY })
    const result = await generateImage({
      model: openai.image(DEFAULT_IMAGE_MODEL),
      prompt,
      n: 1,
      size: body.size ?? DEFAULT_IMAGE_SIZE,
      abortSignal: req.signal,
    })

    return Response.json({
      ok: true,
      prompt,
      image: {
        dataUrl: `data:${result.image.mimeType};base64,${result.image.base64}`,
        mimeType: result.image.mimeType,
      },
      model: DEFAULT_IMAGE_MODEL,
    })
  } catch (error) {
    console.error('[/api/images] error:', error)
    return Response.json({ ok: false, error: errorMessage(error) }, { status: 500 })
  }
}
