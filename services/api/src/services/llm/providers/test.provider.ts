import { LLMError } from '../llm.errors.js';
import type { LLMProvider } from '../llm.provider.js';
import type { LLMRequest, LLMResponse } from '../llm.types.js';

export type TestProviderFailure = 'timeout' | 'authentication' | 'rate_limit' | 'unavailable' | 'invalid_response' | 'unsupported_capability';

export class DeterministicTestLLMProvider implements LLMProvider {
  readonly id = 'test';
  readonly capabilities = {
    chat: true,
    streaming: false,
    vision: false,
    toolCalling: false,
    structuredOutput: false,
    embeddings: false
  } as const;

  constructor(private readonly failure?: TestProviderFailure) {}

  async generate(request: LLMRequest): Promise<LLMResponse> {
    if (this.failure === 'timeout') throw new LLMError('LLM_TIMEOUT', 'Test provider timeout.');
    if (this.failure === 'authentication') throw new LLMError('LLM_AUTHENTICATION_ERROR', 'Test provider authentication failed.');
    if (this.failure === 'rate_limit') throw new LLMError('LLM_RATE_LIMITED', 'Test provider rate limited.');
    if (this.failure === 'unavailable') throw new LLMError('LLM_PROVIDER_UNAVAILABLE', 'Test provider unavailable.', true);
    if (this.failure === 'unsupported_capability') throw new LLMError('LLM_UNSUPPORTED_CAPABILITY', 'Test capability unavailable.');
    if (this.failure === 'invalid_response') return {} as LLMResponse;

    const lastMessage = request.messages.at(-1)?.content ?? '';
    return {
      requestId: request.requestId,
      provider: this.id,
      model: request.model ?? 'test-model',
      content: `Test provider response: ${lastMessage}`,
      finishReason: 'stop',
      usage: { inputTokens: request.messages.reduce((sum, message) => sum + message.content.length, 0), outputTokens: lastMessage.length, totalTokens: request.messages.reduce((sum, message) => sum + message.content.length, 0) + lastMessage.length },
      latencyMs: 1,
      metadata: { deterministic: true }
    };
  }

  async healthCheck() { return { provider: this.id, healthy: !this.failure || this.failure === 'unsupported_capability' }; }
}
