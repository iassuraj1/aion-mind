import { z } from 'zod'

export const ProviderIdSchema = z.enum(['anthropic', 'openai', 'google', 'groq'])
export type ProviderId = z.infer<typeof ProviderIdSchema>

export const ModeSchema = z.enum([
  'auto',
  'reasoning',
  'creative',
  'fast',
  'coding',
  'research',
])
export type Mode = z.infer<typeof ModeSchema>

export const MessageRoleSchema = z.enum(['user', 'assistant', 'system', 'tool'])
export type MessageRole = z.infer<typeof MessageRoleSchema>

export const TextPartSchema = z.object({
  type: z.literal('text'),
  text: z.string(),
})

export const ImagePartSchema = z.object({
  type: z.literal('image'),
  url: z.string().url(),
  mimeType: z.string().optional(),
})

export const MessageContentSchema = z.union([
  z.string(),
  z.array(z.union([TextPartSchema, ImagePartSchema])),
])

export const ChatMessageSchema = z.object({
  role: MessageRoleSchema,
  content: MessageContentSchema,
})
export type ChatMessage = z.infer<typeof ChatMessageSchema>
