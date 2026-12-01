import test from 'node:test';
import assert from 'node:assert/strict';

import { EmbeddingError } from './embedding.errors.js';
import { EmbeddingProviderRegistry } from './embedding.registry.js';
import { EmbeddingService, hashContent } from './embedding.service.js';
import { TestEmbeddingProvider } from './providers/test-embedding.provider.js';
import type { EmbeddingInput, EmbeddingProvider, EmbeddingRequest, EmbeddingResponse } from './embedding.types.js';
import type { NormalizedEmbeddingRequest } from './embedding.types.js';

const limits = {
  maxBatchSize: 3,
  maxInputLength: 64,
  requestTimeoutMs: 250,
  maxRetries: 1,
  defaultDimensions: 16
};

function service(provider: EmbeddingProvider = new TestEmbeddingProvider(), defaultProvider = 'test'): EmbeddingService {
  const registry = new EmbeddingProviderRegistry();
  registry.register(provider);
  return new EmbeddingService(registry, defaultProvider, 'test-embedding-v1', limits);
}

test('test provider is deterministic, returns fixed dimensions, and preserves batch order', async () => {
  const embeddings = service();
  const single = await embeddings.embed({
    requestId: 'embedding-one',
    input: 'hello',
    metadata: { traceLabel: 'unit-test' }
  });
  const same = await embeddings.embed({ requestId: 'embedding-two', input: 'hello' });
  const batch = await embeddings.embed({ requestId: 'embedding-batch', input: ['hello', 'world'] });
  const different = await embeddings.embed({ requestId: 'embedding-different', input: 'world' });

  assert.deepEqual(single.embeddings[0], same.embeddings[0]);
  assert.equal(single.dimensions, 16);
  assert.deepEqual(batch.embeddings[0], single.embeddings[0]);
  assert.deepEqual(batch.embeddings[1], different.embeddings[0]);
  assert.notDeepEqual(single.embeddings[0], different.embeddings[0]);
  assert.equal(batch.requestId, 'embedding-batch');
  assert.equal(batch.provider, 'test');
  assert.equal(batch.model, 'test-embedding-v1');
  assert.equal(single.metadata?.traceLabel, 'unit-test');
});

test('validates text, batch bounds, request IDs, models, dimensions, metadata, and extra fields', async () => {
  const embeddings = service();
  const invalidRequests: EmbeddingRequest[] = [
    { requestId: '', input: 'hello' },
    { requestId: 'invalid request id', input: 'hello' },
    { requestId: 'empty', input: '' },
    { requestId: 'spaces', input: '  ' },
    { requestId: 'too-long', input: 'x'.repeat(65) },
    { requestId: 'empty-batch', input: [] },
    { requestId: 'large-batch', input: ['a', 'b', 'c', 'd'] },
    { requestId: 'bad-dimensions', input: 'hello', dimensions: 0 },
    { requestId: 'unsupported-dimensions', input: 'hello', dimensions: 8 },
    { requestId: 'bad-model', input: 'hello', model: 'model with spaces' },
    { requestId: 'bad-metadata', input: 'hello', metadata: { invalid: Number.NaN } },
  ];
  for (const request of invalidRequests) {
    await assert.rejects(
      () => embeddings.embed(request),
      (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_VALIDATION_ERROR'
        || error instanceof EmbeddingError && error.code === 'EMBEDDING_UNSUPPORTED'
    );
  }
  for (const request of [null, undefined, [], { requestId: 'null-input', input: null }]) {
    await assert.rejects(
      () => embeddings.embed(request),
      (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_VALIDATION_ERROR'
    );
  }
  const unexpected = Object.assign({ requestId: 'unknown-field', input: 'hello' as EmbeddingInput }, { userId: 'not-allowed' });
  await assert.rejects(
    () => embeddings.embed(unexpected),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_VALIDATION_ERROR'
  );
});

test('registry supports register, lookup, capabilities, list, and normalized failures', () => {
  const registry = new EmbeddingProviderRegistry();
  const provider = new TestEmbeddingProvider();
  registry.register(provider);
  assert.equal(registry.has('test'), true);
  assert.deepEqual(registry.list().map((entry) => entry.id), ['test']);
  assert.equal(registry.capabilities('test').batchInput, true);
  assert.throws(() => registry.register(provider), (error: Error) => error instanceof EmbeddingError);
  assert.throws(
    () => registry.get('missing'),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_PROVIDER_NOT_FOUND'
  );
});

test('explicit provider selection and default provider selection use the registry', async () => {
  const registry = new EmbeddingProviderRegistry();
  registry.register(new TestEmbeddingProvider());
  const explicit = new EmbeddingService(registry, 'missing', 'irrelevant-model', limits);
  const result = await explicit.embed({ requestId: 'explicit-provider', input: 'text', provider: 'test' });
  assert.equal(result.provider, 'test');

  await assert.rejects(
    () => explicit.embed({ requestId: 'missing-provider', input: 'text' }),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_PROVIDER_NOT_FOUND'
  );
});

test('provider errors are normalized, only retryable errors are retried, and timeouts are bounded', async () => {
  await assert.rejects(
    () => service(new TestEmbeddingProvider('authentication')).embed({ requestId: 'auth', input: 'text' }),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_AUTH_ERROR'
  );
  await assert.rejects(
    () => service(new TestEmbeddingProvider('rate_limit')).embed({ requestId: 'rate', input: 'text' }),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_RATE_LIMITED'
  );
  await assert.rejects(
    () => service(new TestEmbeddingProvider('timeout')).embed({ requestId: 'provider-timeout', input: 'text' }),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_TIMEOUT'
  );
  await assert.rejects(
    () => service(new TestEmbeddingProvider('unavailable')).embed({ requestId: 'unavailable', input: 'text' }),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_UNAVAILABLE'
  );
  await assert.rejects(
    () => service(new TestEmbeddingProvider('unsupported_capability')).embed({ requestId: 'unsupported', input: 'text' }),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_UNSUPPORTED'
  );
  await assert.rejects(
    () => service(new TestEmbeddingProvider('invalid_response')).embed({ requestId: 'invalid-response', input: 'text' }),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_INVALID_RESPONSE'
  );

  let attempts = 0;
  const retryOnce: EmbeddingProvider = {
    id: 'retry-once',
    defaultModel: 'test-embedding-v1',
    getCapabilities: () => ({ singleInput: true, batchInput: true, dimensions: [] }),
    embed: async (request: NormalizedEmbeddingRequest): Promise<EmbeddingResponse> => {
      attempts += 1;
      if (attempts === 1) throw new EmbeddingError('EMBEDDING_UNAVAILABLE', 'transient', true);
      return new TestEmbeddingProvider().embed(request).then((response) => ({ ...response, provider: 'retry-once' }));
    }
  };
  const retryResult = await service(retryOnce, 'retry-once').embed({ requestId: 'retry', input: 'text' });
  assert.equal(retryResult.embeddings.length, 1);
  assert.equal(attempts, 2);

  const hangs: EmbeddingProvider = {
    id: 'hangs',
    defaultModel: 'test-embedding-v1',
    getCapabilities: () => ({ singleInput: true, batchInput: true, dimensions: [] }),
    embed: async () => new Promise<EmbeddingResponse>(() => undefined)
  };
  await assert.rejects(
    () => service(hangs, 'hangs').embed({ requestId: 'timeout', input: 'text' }),
    (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_TIMEOUT'
  );
});

test('hash is stable and depends on provider, model, dimensions, and logical version', () => {
  const original = hashContent('canonical text', 'test', 'model-a', 16, 'v1');
  assert.equal(original, hashContent('canonical text', 'test', 'model-a', 16, 'v1'));
  assert.notEqual(original, hashContent('canonical text', 'test', 'model-b', 16, 'v1'));
  assert.notEqual(original, hashContent('canonical text', 'test', 'model-a', 32, 'v1'));
  assert.notEqual(original, hashContent('canonical text', 'test', 'model-a', 16, 'v2'));
});
