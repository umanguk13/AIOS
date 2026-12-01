import { createHash } from 'node:crypto';
import { UniqueConstraintError } from 'sequelize';
import { AppError } from '../../errors/app-error.js';
import type { Memory } from '../../database/models/memory.model.js';
import type { MemoryEmbedding } from '../../database/models/memory-embedding.model.js';
import { EmbeddingError } from './embedding.errors.js';
import { EmbeddingProviderRegistry } from './embedding.registry.js';
import type { MemoryEmbeddingRepositoryPort } from './memory-embedding.repository.js';
import type {
  EmbeddingLimits,
  EmbeddingResponse,
  MemoryEmbeddingResponse
} from './embedding.types.js';

const requestIdPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const modelPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
export const EMBEDDING_VERSION = 'v1';

export class EmbeddingService {
  constructor(
    private readonly registry: EmbeddingProviderRegistry,
    private readonly defaultProvider: string,
    private readonly defaultModel: string,
    private readonly limits: EmbeddingLimits,
    private readonly memoryEmbeddings?: MemoryEmbeddingRepositoryPort
  ) {}

  async embed(request: unknown): Promise<EmbeddingResponse> {
    const normalized = validateRequest(request, this.limits);
    const providerId = normalized.provider ?? this.defaultProvider;
    const provider = this.registry.get(providerId);
    const model = normalized.model ?? provider.defaultModel ?? this.defaultModel;
    if (!modelPattern.test(model)) {
      throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'Embedding model is invalid.');
    }
    const capabilities = provider.getCapabilities();
    if (normalized.inputs.length > 1 && !capabilities.batchInput) {
      throw new EmbeddingError('EMBEDDING_UNSUPPORTED', 'The selected embedding provider does not support batch input.');
    }
    if (normalized.inputs.length === 1 && !capabilities.singleInput) {
      throw new EmbeddingError('EMBEDDING_UNSUPPORTED', 'The selected embedding provider does not support single input.');
    }
    if (normalized.dimensions !== undefined && capabilities.dimensions.length
      && !capabilities.supportsCustomDimensions
      && !capabilities.dimensions.includes(normalized.dimensions)) {
      throw new EmbeddingError('EMBEDDING_UNSUPPORTED', 'The selected embedding provider does not support the requested dimensions.');
    }

    const controller = new AbortController();
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutHandle = setTimeout(() => {
        controller.abort();
        reject(new EmbeddingError('EMBEDDING_TIMEOUT', 'Embedding provider exceeded the request timeout.', true));
      }, this.limits.requestTimeoutMs);
    });
    const providerRequest = {
      requestId: normalized.requestId,
      inputs: normalized.inputs,
      model,
      ...(normalized.dimensions === undefined ? {} : { dimensions: normalized.dimensions }),
      ...(normalized.metadata === undefined ? {} : { metadata: normalized.metadata }),
      signal: controller.signal
    };
    try {
      let attempt = 0;
      while (true) {
        try {
          const response = await Promise.race([provider.embed(providerRequest), timeoutPromise]);
          return validateResponse(response, providerId, { ...normalized, model });
        } catch (error) {
          if (controller.signal.aborted) {
            throw new EmbeddingError('EMBEDDING_TIMEOUT', 'Embedding provider exceeded the request timeout.', true);
          }
          const normalizedError = normalizeProviderError(error);
          if (!normalizedError.retryable || attempt >= this.limits.maxRetries) throw normalizedError;
          attempt += 1;
          await wait(Math.min(100 * 2 ** (attempt - 1), 1000), controller.signal);
        }
      }
    } finally {
      if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
    }
  }

  async embedMemory(userId: string, memoryId: string, requestId: string): Promise<MemoryEmbeddingResponse> {
    if (!this.memoryEmbeddings) throw new EmbeddingError('EMBEDDING_UNSUPPORTED', 'Memory embedding persistence is not configured.');
    if (!isUuid(userId) || !isUuid(memoryId) || !requestIdPattern.test(requestId)) {
      throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'Memory embedding identity or request ID is invalid.');
    }
    const memory = await this.memoryEmbeddings.getOwnedMemory(userId, memoryId);
    if (!memory) throw new AppError(404, 'MEMORY_NOT_FOUND', 'Memory was not found.');

    const providerId = this.defaultProvider;
    const model = this.defaultModel;
    const sourceText = canonicalMemoryText(memory);
    const capabilities = this.registry.capabilities(providerId);
    const output = await this.embed({
      requestId,
      input: sourceText,
      provider: providerId,
      model,
      dimensions: capabilities.supportsCustomDimensions || capabilities.dimensions.includes(this.limits.defaultDimensions)
        ? this.limits.defaultDimensions
        : undefined
    });
    const contentHash = hashContent(sourceText, output.provider, output.model, output.dimensions, EMBEDDING_VERSION);
    try {
      const record = await this.memoryEmbeddings.create({
        userId,
        memoryId,
        sourceType: 'MEMORY',
        sourceId: memoryId,
        provider: output.provider,
        model: output.model,
        dimensions: output.dimensions,
        vector: output.embeddings[0],
        contentHash,
        embeddingVersion: EMBEDDING_VERSION,
        metadata: {}
      });
      return serializeMemoryEmbedding(record);
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new EmbeddingError('EMBEDDING_CONFLICT', 'An embedding for this memory, provider, model, and content version already exists.');
      }
      throw error;
    }
  }
}

export function hashContent(text: string, provider: string, model: string, dimensions: number, version: string): string {
  return createHash('sha256')
    .update(JSON.stringify([text, provider, model, dimensions, version]), 'utf8')
    .digest('hex');
}

function validateRequest(request: unknown, limits: EmbeddingLimits) {
  if (!isRecord(request) || typeof request.requestId !== 'string' || !requestIdPattern.test(request.requestId)) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'requestId is invalid.');
  }
  if (Object.keys(request).some((key) => !['requestId', 'input', 'model', 'dimensions', 'provider', 'metadata'].includes(key))) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'Embedding request contains unsupported fields.');
  }
  const model = request.model;
  if (model !== undefined && (typeof model !== 'string' || !modelPattern.test(model))) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'Embedding model is invalid.');
  }
  const provider = request.provider;
  if (provider !== undefined && (typeof provider !== 'string' || !modelPattern.test(provider))) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'Embedding provider is invalid.');
  }
  const dimensions = request.dimensions;
  if (dimensions !== undefined && (typeof dimensions !== 'number' || !Number.isSafeInteger(dimensions) || dimensions < 1 || dimensions > 8192)) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'Embedding dimensions must be a positive integer no greater than 8192.');
  }
  const metadata = request.metadata;
  if (metadata !== undefined && !isSafeMetadata(metadata)) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'Embedding metadata must contain bounded keys and primitive values.');
  }
  const input = request.input;
  const inputs = typeof input === 'string' ? [input] : Array.isArray(input) ? input : [];
  if (!inputs.every(isString)) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', 'Embedding inputs must be text strings.');
  }
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > limits.maxBatchSize) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', `Embedding input must contain between 1 and ${limits.maxBatchSize} text values.`);
  }
  if (inputs.some((input) => typeof input !== 'string' || !input.trim() || input.length > limits.maxInputLength)) {
    throw new EmbeddingError('EMBEDDING_VALIDATION_ERROR', `Each input must be non-empty text of at most ${limits.maxInputLength} characters.`);
  }
  return {
    requestId: request.requestId,
    inputs,
    model,
    ...(provider === undefined ? {} : { provider }),
    ...(dimensions === undefined ? {} : { dimensions }),
    ...(metadata === undefined ? {} : { metadata })
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isSafeMetadata(value: unknown): value is Record<string, string | number | boolean> {
  if (!isRecord(value)) return false;
  const safe = Object.entries(value).every(([key, child]) => /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key)
    && !/(password|passwd|secret|token|credential|api[_-]?key|authorization)/i.test(key)
    && (typeof child === 'string' || typeof child === 'boolean'
      || typeof child === 'number' && Number.isFinite(child)));
  return safe && Buffer.byteLength(JSON.stringify(value), 'utf8') <= 2048;
}

function validateResponse(
  response: EmbeddingResponse,
  providerId: string,
  request: { requestId: string; inputs: string[]; model: string; dimensions?: number }
): EmbeddingResponse {
  if (!response || response.provider !== providerId || response.requestId !== request.requestId
    || response.model !== request.model || !Array.isArray(response.embeddings)
    || response.embeddings.length !== request.inputs.length || !Number.isSafeInteger(response.dimensions)
    || response.dimensions < 1 || !Number.isFinite(response.latencyMs) || response.latencyMs < 0) {
    throw new EmbeddingError('EMBEDDING_INVALID_RESPONSE', 'Embedding provider returned an invalid normalized response.');
  }
  if (request.dimensions !== undefined && request.dimensions !== response.dimensions) {
    throw new EmbeddingError('EMBEDDING_INVALID_RESPONSE', 'Embedding provider returned unexpected dimensions.');
  }
  for (const vector of response.embeddings) {
    if (!Array.isArray(vector) || vector.length !== response.dimensions
      || vector.length === 0 || vector.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
      throw new EmbeddingError('EMBEDDING_INVALID_RESPONSE', 'Embedding provider returned an invalid vector.');
    }
  }
  return response;
}

function normalizeProviderError(error: unknown): EmbeddingError {
  if (error instanceof EmbeddingError) return error;
  return new EmbeddingError('EMBEDDING_PROVIDER_ERROR', 'Embedding provider request failed.');
}

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      reject(new EmbeddingError('EMBEDDING_TIMEOUT', 'Embedding provider exceeded the request timeout.', true));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
}

function canonicalMemoryText(memory: Memory): string {
  return JSON.stringify(sortJsonObject({
    type: memory.type,
    key: memory.key,
    value: memory.value,
    description: memory.description
  }));
}

function sortJsonObject(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonObject);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, child]) => [key, sortJsonObject(child)])
  );
}

function serializeMemoryEmbedding(record: MemoryEmbedding): MemoryEmbeddingResponse {
  return {
    id: record.id,
    memoryId: record.memoryId,
    provider: record.provider,
    model: record.model,
    dimensions: record.dimensions,
    contentHash: record.contentHash,
    embeddingVersion: record.embeddingVersion,
    createdAt: record.createdAt.toISOString()
  };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function toEmbeddingAppError(error: EmbeddingError): AppError {
  const status = error.code === 'EMBEDDING_VALIDATION_ERROR' ? 400
    : error.code === 'EMBEDDING_PROVIDER_NOT_FOUND' || error.code === 'EMBEDDING_MODEL_NOT_FOUND' ? 404
      : error.code === 'EMBEDDING_RATE_LIMITED' ? 429
        : error.code === 'EMBEDDING_TIMEOUT' ? 504
          : error.code === 'EMBEDDING_CONFLICT' ? 409
            : error.code === 'EMBEDDING_AUTH_ERROR' ? 503 : 502;
  return new AppError(status, error.code, error.message);
}
