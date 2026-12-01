import { createHash } from 'node:crypto';
import { EmbeddingError } from '../embedding.errors.js';
import type { EmbeddingProvider } from '../embedding.types.js';
import type { NormalizedEmbeddingRequest, EmbeddingResponse } from '../embedding.types.js';

export type TestEmbeddingFailure =
  | 'timeout'
  | 'authentication'
  | 'rate_limit'
  | 'unavailable'
  | 'invalid_response'
  | 'unsupported_capability';

export const TEST_EMBEDDING_DIMENSIONS = 16;

export class TestEmbeddingProvider implements EmbeddingProvider {
  readonly id = 'test';
  readonly defaultModel = 'test-embedding-v1';

  constructor(private readonly failure?: TestEmbeddingFailure) {}

  getCapabilities() {
    return {
      singleInput: true,
      batchInput: true,
      dimensions: [TEST_EMBEDDING_DIMENSIONS],
      normalizedOutput: false,
      supportsCustomDimensions: false
    };
  }

  async embed(request: NormalizedEmbeddingRequest): Promise<EmbeddingResponse> {
    if (this.failure === 'timeout') throw new EmbeddingError('EMBEDDING_TIMEOUT', 'Test embedding provider timed out.', true);
    if (this.failure === 'authentication') throw new EmbeddingError('EMBEDDING_AUTH_ERROR', 'Test embedding provider authentication failed.');
    if (this.failure === 'rate_limit') throw new EmbeddingError('EMBEDDING_RATE_LIMITED', 'Test embedding provider rate limited.', true);
    if (this.failure === 'unavailable') throw new EmbeddingError('EMBEDDING_UNAVAILABLE', 'Test embedding provider is unavailable.', true);
    if (this.failure === 'unsupported_capability') throw new EmbeddingError('EMBEDDING_UNSUPPORTED', 'Test embedding provider does not support this capability.');
    if (this.failure === 'invalid_response') {
      return {
        provider: this.id,
        model: request.model,
        embeddings: [[Number.NaN]],
        dimensions: 1,
        latencyMs: 0,
        requestId: request.requestId
      };
    }
    if (request.dimensions !== undefined && request.dimensions !== TEST_EMBEDDING_DIMENSIONS) {
      throw new EmbeddingError('EMBEDDING_UNSUPPORTED', 'Test embedding provider only supports its fixed output dimension.');
    }
    if (request.signal.aborted) throw new EmbeddingError('EMBEDDING_TIMEOUT', 'Embedding request was cancelled.', true);

    const started = performance.now();
    const embeddings = request.inputs.map((input) => hashVector(input));
    return {
      provider: this.id,
      model: request.model,
      embeddings,
      dimensions: TEST_EMBEDDING_DIMENSIONS,
      usage: { inputTokens: request.inputs.reduce((total, input) => total + input.length, 0) },
      latencyMs: Math.max(0, performance.now() - started),
      requestId: request.requestId,
      metadata: { ...request.metadata, deterministicTestProvider: true }
    };
  }

  async healthCheck() {
    return {
      provider: this.id,
      healthy: !this.failure || this.failure === 'unsupported_capability'
    };
  }
}

function hashVector(input: string): number[] {
  const digest = createHash('sha256').update(input, 'utf8').digest();
  const vector: number[] = [];
  for (let index = 0; index < TEST_EMBEDDING_DIMENSIONS; index += 1) {
    vector.push(digest.readUInt16BE(index * 2) / 32767.5 - 1);
  }
  return vector;
}
