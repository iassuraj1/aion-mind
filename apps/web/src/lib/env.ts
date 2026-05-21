import { z } from 'zod'

import { hasUsableEnvValue, isPlaceholderEnvValue, isProductionRuntime } from './env-values'

const isProduction = isProductionRuntime()

function addIssue(ctx: z.RefinementCtx, message: string) {
  ctx.addIssue({ code: z.ZodIssueCode.custom, message })
}

function envString(name: string, defaultValue = '') {
  return z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' && defaultValue ? undefined : value,
    z
      .string()
      .trim()
      .default(defaultValue)
      .superRefine((value, ctx) => {
        if (isProduction && isPlaceholderEnvValue(value)) {
          addIssue(ctx, `${name} must be set to a real value in production.`)
        }
      })
  )
}

function optionalEnvString(name: string) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z
      .string()
      .trim()
      .optional()
      .superRefine((value, ctx) => {
        if (value !== undefined && isProduction && isPlaceholderEnvValue(value)) {
          addIssue(ctx, `${name} is a placeholder. Remove it or set a real value.`)
        }
      })
  )
}

function envUrl(name: string, defaultValue = '') {
  return z
    .string()
    .trim()
    .default(defaultValue)
    .superRefine((value, ctx) => {
      if (!value) {
        if (isProduction) addIssue(ctx, `${name} must be set in production.`)
        return
      }

      try {
        new URL(value)
      } catch {
        addIssue(ctx, `${name} must be a valid URL.`)
      }

      if (isProduction && isPlaceholderEnvValue(value)) {
        addIssue(ctx, `${name} must not be a placeholder in production.`)
      }
    })
}

function optionalEnvUrl(name: string) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z
      .string()
      .trim()
      .optional()
      .superRefine((value, ctx) => {
        if (value === undefined) return
        try {
          new URL(value)
        } catch {
          addIssue(ctx, `${name} must be a valid URL.`)
        }
        if (isProduction && isPlaceholderEnvValue(value)) {
          addIssue(ctx, `${name} must not be a placeholder in production.`)
        }
      })
  )
}

function prefixedEnvString(name: string, prefixes: string[]) {
  return envString(name).superRefine((value, ctx) => {
    if (!hasUsableEnvValue(value)) return
    if (!prefixes.some((prefix) => value.startsWith(prefix))) {
      addIssue(ctx, `${name} must start with ${prefixes.join(' or ')}.`)
    }
  })
}

function optionalPrefixedEnvString(name: string, prefixes: string[]) {
  return optionalEnvString(name).superRefine((value, ctx) => {
    if (!hasUsableEnvValue(value)) return
    if (!prefixes.some((prefix) => value.startsWith(prefix))) {
      addIssue(ctx, `${name} must start with ${prefixes.join(' or ')}.`)
    }
  })
}

// ---------------------------------------------------------------------------
// Public env: safe to expose to the browser.
//
// Each process.env.NEXT_PUBLIC_* value must be referenced explicitly so Next.js
// can statically inline it into the client bundle.
// ---------------------------------------------------------------------------
const publicSchema = z.object({
  NEXT_PUBLIC_APP_URL: envUrl('NEXT_PUBLIC_APP_URL', 'http://localhost:3000'),
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: prefixedEnvString('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', [
    'pk_test_',
    'pk_live_',
  ]),
  NEXT_PUBLIC_CLERK_SIGN_IN_URL: z.string().default('/sign-in'),
  NEXT_PUBLIC_CLERK_SIGN_UP_URL: z.string().default('/sign-up'),
  NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL: z.string().default('/chat'),
  NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL: z.string().default('/chat'),
  NEXT_PUBLIC_SUPABASE_URL: envUrl('NEXT_PUBLIC_SUPABASE_URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: prefixedEnvString('NEXT_PUBLIC_SUPABASE_ANON_KEY', [
    'eyJ',
    'sb_publishable_',
  ]),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: prefixedEnvString('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', [
    'pk_test_',
    'pk_live_',
  ]),
  NEXT_PUBLIC_POSTHOG_KEY: optionalPrefixedEnvString('NEXT_PUBLIC_POSTHOG_KEY', ['phc_']).default(
    ''
  ),
  NEXT_PUBLIC_POSTHOG_HOST: envUrl('NEXT_PUBLIC_POSTHOG_HOST', 'https://app.posthog.com'),
  NEXT_PUBLIC_SENTRY_DSN: optionalEnvUrl('NEXT_PUBLIC_SENTRY_DSN'),
  NEXT_PUBLIC_R2_PUBLIC_URL: optionalEnvUrl('NEXT_PUBLIC_R2_PUBLIC_URL'),
})

const _publicEnv = publicSchema.safeParse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  NEXT_PUBLIC_CLERK_SIGN_IN_URL: process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL,
  NEXT_PUBLIC_CLERK_SIGN_UP_URL: process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL,
  NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL: process.env.NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL,
  NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL: process.env.NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
  NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_R2_PUBLIC_URL: process.env.NEXT_PUBLIC_R2_PUBLIC_URL,
})

if (!_publicEnv.success) {
  console.error('Invalid public environment variables:')
  console.error(_publicEnv.error.flatten().fieldErrors)
  throw new Error('Invalid public environment variables. Check your .env.local file.')
}

export const publicEnv = _publicEnv.data

// ---------------------------------------------------------------------------
// Server-only env: never sent to the browser.
// Validated only when getServerEnv() is called from server code.
// ---------------------------------------------------------------------------
const serverSchema = z.object({
  CLERK_SECRET_KEY: prefixedEnvString('CLERK_SECRET_KEY', ['sk_test_', 'sk_live_']),
  SUPABASE_SERVICE_ROLE_KEY: prefixedEnvString('SUPABASE_SERVICE_ROLE_KEY', ['eyJ', 'sb_secret_']),
  ANTHROPIC_API_KEY: prefixedEnvString('ANTHROPIC_API_KEY', ['sk-ant-']),
  OPENAI_API_KEY: prefixedEnvString('OPENAI_API_KEY', ['sk-', 'sk-proj-']),
  GOOGLE_AI_API_KEY: optionalPrefixedEnvString('GOOGLE_AI_API_KEY', ['AIza']),
  MICROSOFT_COPILOT_API_KEY: optionalEnvString('MICROSOFT_COPILOT_API_KEY'),
  GROQ_API_KEY: prefixedEnvString('GROQ_API_KEY', ['gsk_']),
  HELICONE_API_KEY: optionalEnvString('HELICONE_API_KEY'),
  STRIPE_SECRET_KEY: prefixedEnvString('STRIPE_SECRET_KEY', ['sk_test_', 'sk_live_']),
  STRIPE_WEBHOOK_SECRET: prefixedEnvString('STRIPE_WEBHOOK_SECRET', ['whsec_']),
  UPSTASH_REDIS_REST_URL: envUrl('UPSTASH_REDIS_REST_URL'),
  UPSTASH_REDIS_REST_TOKEN: envString('UPSTASH_REDIS_REST_TOKEN'),
  R2_ACCOUNT_ID: optionalEnvString('R2_ACCOUNT_ID'),
  R2_ACCESS_KEY_ID: optionalEnvString('R2_ACCESS_KEY_ID'),
  R2_SECRET_ACCESS_KEY: optionalEnvString('R2_SECRET_ACCESS_KEY'),
  R2_BUCKET_NAME: optionalEnvString('R2_BUCKET_NAME'),
  ORCHESTRATOR_URL: envUrl('ORCHESTRATOR_URL', 'http://localhost:8000'),
  ORCHESTRATOR_SECRET: envString('ORCHESTRATOR_SECRET', isProduction ? '' : 'dev-internal-secret'),
  SENTRY_AUTH_TOKEN: optionalEnvString('SENTRY_AUTH_TOKEN'),
})

let _serverEnv: z.infer<typeof serverSchema> | undefined

export function getServerEnv(): z.infer<typeof serverSchema> {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() must only be called on the server.')
  }
  if (!_serverEnv) {
    const parsed = serverSchema.safeParse(process.env)
    if (!parsed.success) {
      console.error('Invalid server environment variables:')
      console.error(parsed.error.flatten().fieldErrors)
      throw new Error('Invalid server environment variables. Check your .env.local file.')
    }
    _serverEnv = parsed.data
  }
  return _serverEnv
}
