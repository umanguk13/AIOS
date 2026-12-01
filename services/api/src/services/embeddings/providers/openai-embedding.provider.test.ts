import test from 'node:test';
import assert from 'node:assert/strict';

import { AuthenticationError } from 'openai';
import type { CreateEmbeddingResponse } from 'openai/resources/embeddings.js';
import type { EmbeddingCreateParams } from 'openai/resources/embeddings.js';

import { EmbeddingError } from '../embedding.errors.js';
import type { NormalizedEmbeddingRequest } from '../embedding.types.js';
import { OpenAIEmbeddingProvider, type OpenAIEmbeddingsClient } from './openai-embedding.provider.js';

const config = {
  apiKey: 'test-only-key',
  defaultModel: 'text-embedding-3-small',
  requestTimeoutMs: 1000,
  connectTimeoutMs: 500
};

function request(overrides: Partial<NormalizedEmbeddingRequest> = {}): NormalizedEmbeddingRequest {
  return {
    requestId: 'openai-embedding-test',
    inputs: ['first', 'second'],
    model: 'text-embedding-3-small',
    dimensions: 2,
    signal: new AbortController().signal,
    ...overrides
  };
}

function response(): CreateEmbeddingResponse {
  return {
    object: 'list',
    model: 'text-embedding-3-small',
    data: [
      { object: 'embedding', index: 1, embedding: [0.2, 0.3] },
      { object: 'embedding', index: 0, embedding: [0.1, 0.4] }
    ],
    usage: { prompt_tokens: 4, total_tokens: 4 }
  };
}

test('OpenAI embeddings normalize batch order, model, dimensions, usage, and request ID', async () => {
  let body: EmbeddingCreateParams | undefined;
  let requestOptions: { signal: AbortSignal } | undefined;
  const client: OpenAIEmbeddingsClient = {
    create: async (payload: EmbeddingCreateParams, options: { signal: AbortSignal }) => {
      body = payload;
      requestOptions = options;
      return response();
    }
  };
  const result = await new OpenAIEmbeddingProvider(config, client).embed(request());
  assert.deepEqual(body?.input, ['first', 'second']);
  assert.equal(body?.model, config.defaultModel);
  assert.equal(body?.dimensions, 2);
  assert.equal(requestOptions?.signal?.aborted, false);
  assert.deepEqual(result.embeddings, [[0.1, 0.4], [0.2, 0.3]]);
  assert.equal(result.dimensions, 2);
  assert.equal(result.requestId, 'openai-embedding-test');
  assert.deepEqual(result.usage, { inputTokens: 4, totalTokens: 4 });
  assert.ok(result.latencyMs >= 0);
});

test('OpenAI embedding provider rejects malformed batch ordering and unsupported dimensions', async () => {
  const malformedBatch: OpenAIEmbeddingsClient = {
    create: async () => ({
      ...response(),
      data: [
        { object: 'embedding', index: 0, embedding: [0.1, 0.4] },
        { object: 'embedding', index: 0, embedding: [0.2, 0.3] }
      ]
    })
  };
  await assert.rejects(
    () => new OpenAIEmbeddingProvider(config, malformedBatch).embed(request()),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_INVALID_RESPONSE'
  );

  const noCalls: OpenAIEmbeddingsClient = { create: async () => response() };
  await assert.rejects(
    () => new OpenAIEmbeddingProvider(config, noCalls).embed(request({ model: 'text-embedding-ada-002', dimensions: 2 })),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_UNSUPPORTED'
  );
});

test('OpenAI embedding failures do not expose credentials or provider response details', async () => {
  const missing = new OpenAIEmbeddingProvider({ ...config, apiKey: '' });
  await assert.rejects(
    () => missing.embed(request()),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_AUTH_ERROR'
      && !error.message.includes('test-only-key')
  );

  const authClient: OpenAIEmbeddingsClient = {
    create: async () => {
      throw new AuthenticationError(401, {}, 'provider-secret-response', new Headers());
    }
  };
  await assert.rejects(
    () => new OpenAIEmbeddingProvider(config, authClient).embed(request()),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_AUTH_ERROR'
      && !error.message.includes('provider-secret-response')
  );
});
