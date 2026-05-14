import { z } from 'zod'

import { SubscriptionTierSchema } from './billing'

export const UserProfileSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string().nullable(),
  subscriptionTier: SubscriptionTierSchema,
  creditsBalance: z.number().int(),
  createdAt: z.string().datetime(),
})
export type UserProfile = z.infer<typeof UserProfileSchema>
