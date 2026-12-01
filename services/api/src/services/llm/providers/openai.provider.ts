import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  BadRequestError,
  APIUserAbortError,
  RateLimitError
} from 'openai';
import type {
  EasyInputMessage,
  Response,
  ResponseCreateParamsNonStreaming
} from 'openai/resources/responses/responses.js';

import { LLMError } from '../llm.errors.js';
import type { LLMProvider } from '../llm.provider.js';
import type { LLMRequest, LLMResponse } from '../llm.types.js';
import type { OpenAIProviderConfig } from './openai.config.js';

export type OpenAIResponsesClient = Pick<OpenAI, 'responses'>;

export class OpenAIProvider implements LLMProvider {
  readonly id = 'openai';
  readonly capabilities = {
    chat: true,
    streaming: false,
    vision: false,
    toolCalling: false,
    structuredOutput: false,
    embeddings: false
  } as const;

  private readonly client: OpenAIResponsesClient | null;

  constructor(private readonly config: OpenAIProviderConfig, client?: OpenAIResponsesClient) {
    this.client = client ?? (config.apiKey
      ? new OpenAI({ apiKey: config.apiKey, timeout: config.requestTimeoutMs, maxRetries: config.maxRetries })
      : null);
  }

  async generate(request: LLMRequest): Promise<LLMResponse> {
    const model = request.model ?? this.config.defaultModel;
    if (!model) throw new LLMError('LLM_INVALID_REQUEST', 'OpenAI model is not configured.');
    if (!this.client || !this.config.apiKey) {
      throw new LLMError('LLM_AUTHENTICATION_ERROR', 'OpenAI credentials are not configured.');
    }
    if (request.parameters?.stopSequences?.length) {
      throw new LLMError('LLM_INVALID_REQUEST', 'stopSequences are not supported by the Responses adapter yet.');
    }

    const instructions = request.messages
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n\n') || undefined;
    const input: EasyInputMessage[] = request.messages
      .filter((message) => message.role !== 'system')
      .map((message) => ({ role: normalizeRole(message.role), content: message.content }));
    const parameters = request.parameters;
    const body: ResponseCreateParamsNonStreaming = {
      model: model as ResponseCreateParamsNonStreaming['model'],
      input,
      instructions,
      temperature: parameters?.temperature,
      top_p: parameters?.topP,
      max_output_tokens: parameters?.maxTokens,
      stream: false,
      store: false
    };
    const started = performance.now();

    try {
      const response = await this.client.responses.create(body, {
        ...(request.signal ? { signal: request.signal } : {}),
        ...(request.timeoutMs ? { timeout: request.timeoutMs } : {})
      });
      return normalizeResponse(response, request.requestId, model, performance.now() - started);
    } catch (error) {
      throw translateOpenAIError(error);
    }
  }

  async healthCheck() {
    return {
      provider: this.id,
      healthy: Boolean(this.client && this.config.apiKey),
      message: this.client && this.config.apiKey ? undefined : 'OpenAI credentials are not configured.'
    };
  }
}

function normalizeRole(role: string): EasyInputMessage['role'] {
  if (role === 'system' || role === 'user' || role === 'assistant') return role;
  throw new LLMError('LLM_INVALID_REQUEST', `OpenAI does not support message role '${role}'.`);
}

function normalizeResponse(response: Response, requestId: string, requestedModel: string, latencyMs: number): LLMResponse {
  const content = response.output_text;
  if (!content) throw new LLMError('LLM_RESPONSE_INVALID', 'OpenAI returned no usable text.');

  const usage = response.usage;
  return {
    requestId,
    provider: 'openai',
    model: response.model || requestedModel,
    content,
    finishReason: normalizeFinishReason(response),
    usage: usage ? {
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      totalTokens: usage.total_tokens,
      ...(usage.input_tokens_details?.cached_tokens ? { cachedTokens: usage.input_tokens_details.cached_tokens } : {}),
      ...(usage.output_tokens_details?.reasoning_tokens ? { reasoningTokens: usage.output_tokens_details.reasoning_tokens } : {})
    } : undefined,
    latencyMs,
    metadata: { openaiResponseId: response.id }
  };
}

function normalizeFinishReason(response: Response): LLMResponse['finishReason'] {
  const incompleteReason = response.incomplete_details?.reason;
  if (incompleteReason === 'max_output_tokens') return 'length';
  if (incompleteReason === 'content_filter') return 'content_filter';
  if (response.status === 'completed') return 'stop';
  return 'unknown';
}

function translateOpenAIError(error: unknown): LLMError {
  if (error instanceof APIUserAbortError || (error instanceof Error && error.name === 'AbortError')) return new LLMError('LLM_CANCELLED', 'OpenAI request was cancelled.');
  if (error instanceof AuthenticationError || (error instanceof APIError && error.status === 401)) {
    return new LLMError('LLM_AUTHENTICATION_ERROR', 'OpenAI authentication failed.');
  }
  if (error instanceof RateLimitError || (error instanceof APIError && error.status === 429)) {
    return new LLMError('LLM_RATE_LIMITED', 'OpenAI rate limit reached.', true);
  }
  if (error instanceof APIConnectionTimeoutError) {
    return new LLMError('LLM_TIMEOUT', 'OpenAI request timed out.', true);
  }
  if (error instanceof APIConnectionError) {
    return new LLMError('LLM_PROVIDER_UNAVAILABLE', 'OpenAI is unavailable.', true);
  }
  if (error instanceof BadRequestError || (error instanceof APIError && error.status === 400)) {
    return new LLMError('LLM_INVALID_REQUEST', 'OpenAI rejected the request.');
  }
  if (error instanceof APIError && error.status !== undefined && error.status >= 500) {
    return new LLMError('LLM_PROVIDER_UNAVAILABLE', 'OpenAI is unavailable.', true);
  }
  if (error instanceof LLMError) return error;
  return new LLMError('LLM_PROVIDER_ERROR', 'OpenAI provider request failed.');
}
