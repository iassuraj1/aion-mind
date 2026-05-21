import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/types/supabase'
import { publicEnv } from './env'

export type TypedSupabaseClient = SupabaseClient<Database>

// ---------------------------------------------------------------------------
// Browser client — uses anon key, fully respects Row-Level Security.
// ---------------------------------------------------------------------------
let _browserClient: TypedSupabaseClient | undefined

export function createBrowserClient(): TypedSupabaseClient {
  if (_browserClient) return _browserClient
  _browserClient = createClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
  return _browserClient
}

function createRawClient() {
  return createRawServerClient()
}

// ---------------------------------------------------------------------------
// Server client — uses service role key, BYPASSES Row-Level Security.
// Only use in server-side code: webhooks, crons, RPC calls.
// ---------------------------------------------------------------------------
export function createServerClient(): TypedSupabaseClient {
  // require() keeps this server-only (never bundled into client JS)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getServerEnv } = require('./env') as typeof import('./env')
  const env = getServerEnv()
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  })
}

// ---------------------------------------------------------------------------
// Raw (untyped) client for RPC calls.
// The stub types in supabase.ts are hand-written and cause TS narrowing issues
// with .rpc() args. The real generated types (pnpm db:types) replace this stub.
// ---------------------------------------------------------------------------
export function createRawServerClient() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getServerEnv } = require('./env') as typeof import('./env')
  const env = getServerEnv()
  // Plain createClient without Database generic — fully permissive rpc() types
  return createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  })
}

// ---------------------------------------------------------------------------
// Credit RPC helpers (always service role — these write to the ledger)
// ---------------------------------------------------------------------------

export async function reserveCredits(params: {
  userId: string
  amount: number
  referenceId: string
  idempotencyKey: string
}): Promise<string> {
  const db = createRawClient()
  const { data, error } = await db.rpc('reserve_credits', {
    p_user_id: params.userId,
    p_amount: params.amount,
    p_reference_id: params.referenceId,
    p_idempotency_key: params.idempotencyKey,
  })
  if (error) {
    if (error.message.includes('insufficient_credits')) {
      throw new InsufficientCreditsError(error.message)
    }
    throw new Error(`reserve_credits failed: ${error.message}`)
  }
  return data as string
}

export async function finalizeCredits(ledgerId: string, actualAmount: number): Promise<void> {
  const db = createRawClient()
  const { error } = await db.rpc('finalize_credits', {
    p_ledger_id: ledgerId,
    p_actual_amount: actualAmount,
  })
  if (error) throw new Error(`finalize_credits failed: ${error.message}`)
}

export async function refundCredits(ledgerId: string): Promise<void> {
  const db = createRawClient()
  const { error } = await db.rpc('refund_credits', { p_ledger_id: ledgerId })
  if (error) throw new Error(`refund_credits failed: ${error.message}`)
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class InsufficientCreditsError extends Error {
  readonly code = 'INSUFFICIENT_CREDITS'
  constructor(message: string) {
    super(message)
    this.name = 'InsufficientCreditsError'
  }
}
