import Anthropic, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  BadRequestError,
  APIUserAbortError,
  RateLimitError
} from '@anthropic-ai/sdk';
import type {
  Message,
  MessageCreateParamsNonStreaming,
  MessageParam
} from '@anthropic-ai/sdk/resources/messages/messages.js';

import { LLMError } from '../llm.errors.js';
import type { LLMProvider } from '../llm.provider.js';
import type { LLMRequest, LLMResponse } from '../llm.types.js';
import type { AnthropicProviderConfig } from './anthropic.config.js';

export type AnthropicMessagesClient = Pick<Anthropic, 'messages'>;

export class AnthropicProvider implements LLMProvider {
  readonly id = 'anthropic';
  readonly capabilities = {
    chat: true,
    streaming: false,
    vision: false,
    toolCalling: false,
    structuredOutput: false,
    embeddings: false
  } as const;

  private readonly client: AnthropicMessagesClient | null;

  constructor(private readonly config: AnthropicProviderConfig, client?: AnthropicMessagesClient) {
    this.client = client ?? (config.apiKey
      ? new Anthropic({ apiKey: config.apiKey, timeout: config.requestTimeoutMs, maxRetries: config.maxRetries })
      : null);
  }

  async generate(request: LLMRequest): Promise<LLMResponse> {
    const model = request.model ?? this.config.defaultModel;
    if (!model) throw new LLMError('LLM_INVALID_REQUEST', 'Anthropic model is not configured.');
    if (!this.client || !this.config.apiKey) {
      throw new LLMError('LLM_AUTHENTICATION_ERROR', 'Anthropic credentials are not configured.');
    }

    const system = request.messages.filter((message) => message.role === 'system').map((message) => message.content).join('\n\n') || undefined;
    const messages: MessageParam[] = request.messages
      .filter((message) => message.role !== 'system')
      .map((message) => ({ role: normalizeRole(message.role), content: message.content }));
    if (!messages.length) throw new LLMError('LLM_INVALID_REQUEST', 'Anthropic requires at least one user or assistant message.');

    const parameters = request.parameters;
    const body: MessageCreateParamsNonStreaming = {
      model: model as MessageCreateParamsNonStreaming['model'],
      max_tokens: parameters?.maxTokens ?? this.config.defaultMaxTokens,
      messages,
      system,
      temperature: parameters?.temperature,
      top_p: parameters?.topP,
      stop_sequences: parameters?.stopSequences,
      stream: false
    };
    const started = performance.now();

    try {
      const response = await this.client.messages.create(body, {
        ...(request.signal ? { signal: request.signal } : {}),
        ...(request.timeoutMs ? { timeout: request.timeoutMs } : {})
      });
      return normalizeResponse(response, request.requestId, model, performance.now() - started);
    } catch (error) {
      throw translateAnthropicError(error);
    }
  }

  async healthCheck() {
    return {
      provider: this.id,
      healthy: Boolean(this.client && this.config.apiKey),
      message: this.client && this.config.apiKey ? undefined : 'Anthropic credentials are not configured.'
    };
  }
}

function normalizeRole(role: string): MessageParam['role'] {
  if (role === 'user' || role === 'assistant') return role;
  throw new LLMError('LLM_INVALID_REQUEST', `Anthropic does not support message role '${role}'.`);
}

function normalizeResponse(response: Message, requestId: string, requestedModel: string, latencyMs: number): LLMResponse {
  const content = response.content
    .filter((block): block is Extract<Message['content'][number], { type: 'text' }> => block.type === 'text')
    .map((block) => block.text)
    .join('');
  if (!content) throw new LLMError('LLM_RESPONSE_INVALID', 'Anthropic returned no usable text.');

  return {
    requestId,
    provider: 'anthropic',
    model: response.model || requestedModel,
    content,
    finishReason: normalizeFinishReason(response.stop_reason),
    usage: response.usage ? {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      totalTokens: response.usage.input_tokens + response.usage.output_tokens,
      ...(response.usage.cache_read_input_tokens ? { cachedTokens: response.usage.cache_read_input_tokens } : {})
    } : undefined,
    latencyMs,
    metadata: { anthropicResponseId: response.id }
  };
}

function normalizeFinishReason(reason: string | null): LLMResponse['finishReason'] {
  if (reason === 'max_tokens') return 'length';
  if (reason === 'tool_use') return 'tool_call';
  if (reason === 'end_turn' || reason === 'stop_sequence') return 'stop';
  return 'unknown';
}

function translateAnthropicError(error: unknown): LLMError {
  if (error instanceof APIUserAbortError || (error instanceof Error && error.name === 'AbortError')) return new LLMError('LLM_CANCELLED', 'Anthropic request was cancelled.');
  if (error instanceof AuthenticationError || (error instanceof APIError && error.status === 401)) {
    return new LLMError('LLM_AUTHENTICATION_ERROR', 'Anthropic authentication failed.');
  }
  if (error instanceof RateLimitError || (error instanceof APIError && error.status === 429)) {
    return new LLMError('LLM_RATE_LIMITED', 'Anthropic rate limit reached.', true);
  }
  if (error instanceof APIConnectionTimeoutError) {
    return new LLMError('LLM_TIMEOUT', 'Anthropic request timed out.', true);
  }
  if (error instanceof APIConnectionError) {
    return new LLMError('LLM_PROVIDER_UNAVAILABLE', 'Anthropic is unavailable.', true);
  }
  if (error instanceof BadRequestError || (error instanceof APIError && error.status === 400)) {
    return new LLMError('LLM_INVALID_REQUEST', 'Anthropic rejected the request.');
  }
  if (error instanceof APIError && error.status !== undefined && error.status >= 500) {
    return new LLMError('LLM_PROVIDER_UNAVAILABLE', 'Anthropic is unavailable.', true);
  }
  if (error instanceof LLMError) return error;
  return new LLMError('LLM_PROVIDER_ERROR', 'Anthropic provider request failed.');
}
