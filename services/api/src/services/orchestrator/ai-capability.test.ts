import test from 'node:test';
import assert from 'node:assert/strict';
import { AICapabilityResolver, FUTURE_AI_CAPABILITIES } from './ai-capability.js';

test('capability resolution defaults ordinary requests to LLM and preserves embeddings', () => {
  const resolver = new AICapabilityResolver();
  assert.equal(resolver.resolve(), 'LLM');
  assert.equal(resolver.resolve({ requestedCapability: 'EMBEDDING' }), 'EMBEDDING');
});

test('neural execution requires an explicit trusted internal request', () => {
  const resolver = new AICapabilityResolver();
  assert.throws(
    () => resolver.resolve({ requestedCapability: 'NEURAL_MODEL' }),
    (error: { code?: string }) => error.code === 'AI_CAPABILITY_FORBIDDEN'
  );
  assert.equal(
    resolver.resolve({ requestedCapability: 'NEURAL_MODEL', trustedInternalRequest: true }),
    'NEURAL_MODEL'
  );
});

test('RETRIEVAL is named as a future capability but cannot be resolved or executed', () => {
  const resolver = new AICapabilityResolver();
  assert.deepEqual(FUTURE_AI_CAPABILITIES, ['RETRIEVAL']);
  assert.throws(
    () => resolver.resolve({ requestedCapability: 'RETRIEVAL' as never }),
    (error: { code?: string }) => error.code === 'AI_CAPABILITY_UNSUPPORTED'
  );
});
