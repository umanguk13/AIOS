import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  BadRequestError,
  RateLimitError
} from 'openai';
import type { CreateEmbeddingResponse, EmbeddingCreateParams } from 'openai/resources/embeddings.js';

import { EmbeddingError } from '../embedding.errors.js';
import type { EmbeddingProvider } from '../embedding.types.js';
import type { EmbeddingResponse, NormalizedEmbeddingRequest } from '../embedding.types.js';

export interface OpenAIEmbeddingConfig {
  apiKey: string;
  defaultModel: string;
  requestTimeoutMs: number;
  connectTimeoutMs: number;
}

export interface OpenAIEmbeddingsClient {
  create(params: EmbeddingCreateParams, options: { signal: AbortSignal }): Promise<CreateEmbeddingResponse>;
}

export class OpenAIEmbeddingProvider implements EmbeddingProvider {
  readonly id = 'openai';
  private readonly client: OpenAIEmbeddingsClient | null;
  readonly defaultModel: string;

  constructor(private readonly config: OpenAIEmbeddingConfig, client?: OpenAIEmbeddingsClient) {
    this.defaultModel = config.defaultModel;
    if (client) {
      this.client = client;
    } else if (config.apiKey) {
      const sdkClient = new OpenAI({
        apiKey: config.apiKey,
        timeout: config.requestTimeoutMs,
        maxRetries: 0,
        fetch: createConnectTimeoutFetch(config.connectTimeoutMs)
      });
      this.client = {
        create: async (params, options) => sdkClient.embeddings.create(params, options)
      };
    } else {
      this.client = null;
    }
  }

  getCapabilities() {
    return { singleInput: true, batchInput: true, dimensions: [], supportsCustomDimensions: true };
  }

  async embed(request: NormalizedEmbeddingRequest): Promise<EmbeddingResponse> {
    if (!this.client || !this.config.apiKey) {
      throw new EmbeddingError('EMBEDDING_AUTH_ERROR', 'OpenAI embedding credentials are not configured.');
    }
    const model = request.model || this.config.defaultModel;
    if (!model) throw new EmbeddingError('EMBEDDING_MODEL_NOT_FOUND', 'OpenAI embedding model is not configured.');
    if (request.dimensions !== undefined && !model.startsWith('text-embedding-3-')) {
      throw new EmbeddingError('EMBEDDING_UNSUPPORTED', 'OpenAI output dimensions are configurable only for text-embedding-3 models.');
    }
    const body: EmbeddingCreateParams = {
      model,
      input: request.inputs,
      ...(request.dimensions === undefined ? {} : { dimensions: request.dimensions }),
      encoding_format: 'float'
    };
    const started = performance.now();
    try {
      const result = await this.client.create(body, { signal: request.signal });
      if (!result || typeof result.model !== 'string' || !Array.isArray(result.data)
        || result.data.length !== request.inputs.length
        || result.data.some((entry) => !entry || !Number.isSafeInteger(entry.index)
          || entry.index < 0 || entry.index >= request.inputs.length || !Array.isArray(entry.embedding))
        || new Set(result.data.map((entry) => entry.index)).size !== request.inputs.length) {
        throw new EmbeddingError('EMBEDDING_INVALID_RESPONSE', 'OpenAI returned an invalid embedding batch.');
      }
      const ordered = [...result.data].sort((left, right) => left.index - right.index);
      return {
        provider: this.id,
        model: result.model || model,
        embeddings: ordered.map((entry) => entry.embedding),
        dimensions: ordered[0]?.embedding.length ?? 0,
        ...(result.usage ? {
          usage: {
            inputTokens: result.usage.prompt_tokens,
            totalTokens: result.usage.total_tokens
          }
        } : {}),
        latencyMs: Math.max(0, performance.now() - started),
        requestId: request.requestId,
        ...(request.metadata ? { metadata: request.metadata } : {})
      };
    } catch (error) {
      throw translateOpenAIEmbeddingError(error);
    }
  }

  async healthCheck() {
    return {
      provider: this.id,
      healthy: Boolean(this.client && this.config.apiKey),
      message: this.client && this.config.apiKey ? undefined : 'OpenAI embedding credentials are not configured.'
    };
  }
}

function createConnectTimeoutFetch(timeoutMs: number): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, controller.signal]) : controller.signal;
    try {
      return await fetch(input, { ...init, signal });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new EmbeddingError('EMBEDDING_TIMEOUT', 'OpenAI embedding connection timed out.', true);
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  };
}

function translateOpenAIEmbeddingError(error: unknown): EmbeddingError {
  if (error instanceof EmbeddingError) return error;
  if (error instanceof AuthenticationError || (error instanceof APIError && error.status === 401)) {
    return new EmbeddingError('EMBEDDING_AUTH_ERROR', 'OpenAI embedding authentication failed.');
  }
  if (error instanceof RateLimitError || (error instanceof APIError && error.status === 429)) {
    return new EmbeddingError('EMBEDDING_RATE_LIMITED', 'OpenAI embedding rate limit reached.', true);
  }
  if (error instanceof APIConnectionTimeoutError) {
    return new EmbeddingError('EMBEDDING_TIMEOUT', 'OpenAI embedding request timed out.', true);
  }
  if (error instanceof APIConnectionError) {
    return new EmbeddingError('EMBEDDING_UNAVAILABLE', 'OpenAI embedding service is unavailable.', true);
  }
  if (error instanceof BadRequestError || (error instanceof APIError && error.status === 400)) {
    return new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'OpenAI rejected the embedding request.');
  }
  if (error instanceof APIError && error.status !== undefined && error.status >= 500) {
    return new EmbeddingError('EMBEDDING_UNAVAILABLE', 'OpenAI embedding service is unavailable.', true);
  }
  return new EmbeddingError('EMBEDDING_PROVIDER_ERROR', 'OpenAI embedding request failed.');
}
