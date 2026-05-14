import { z } from 'zod'

export const SubscriptionTierSchema = z.enum(['free', 'pro', 'studio'])
export type SubscriptionTier = z.infer<typeof SubscriptionTierSchema>

export const TIER_CREDITS: Record<SubscriptionTier, number> = {
  free: 0,
  pro: 1_000_000,
  studio: 5_000_000,
}

export const TIER_PRICES_USD: Record<SubscriptionTier, number> = {
  free: 0,
  pro: 20,
  studio: 80,
}

// 1 credit = $0.000001 of provider cost
export const MICROS_PER_CREDIT = 1
