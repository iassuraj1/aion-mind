import type { CoreMessage } from 'ai'
import type { GenerationRequest } from '../types'

/**
 * Builds a params object for generateText / streamText,
 * omitting optional fields that are undefined.
 * Required because exactOptionalPropertyTypes=true rejects `key: undefined`.
 */
export function buildCallParams(model: ReturnType<(m: string) => unknown>, req: GenerationRequest) {
  return {
    model,
    messages: req.messages as CoreMessage[],
    ...(req.system !== undefined && { system: req.system }),
    ...(req.temperature !== undefined && { temperature: req.temperature }),
    ...(req.maxTokens !== undefined && { maxTokens: req.maxTokens }),
  }
}
