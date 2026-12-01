import type { LLMMessage } from './llm.types.js';

export const TOKEN_ESTIMATOR_ID = 'utf8-byte-upper-bound' as const;

export function estimateInputTokens(messages: readonly Pick<LLMMessage, 'content'>[]): number {
  return messages.reduce((total, message) => total + Buffer.byteLength(message.content, 'utf8'), 0);
}
