import test from 'node:test';
import assert from 'node:assert/strict';

import { LLMProviderRegistry } from './llm.registry.js';
import { loadEnv } from '../../config/env.js';
import { createLLMProviderRegistry } from './providers/registry.js';
import { DeterministicTestLLMProvider } from './providers/test.provider.js';

test('registry lists capabilities without exposing provider implementation details', () => {
  const registry = new LLMProviderRegistry();
  registry.register(new DeterministicTestLLMProvider());

  assert.equal(registry.has('test'), true);
  assert.deepEqual(registry.list().map((provider) => provider.id), ['test']);
  assert.equal(registry.capabilities('test').chat, true);
  assert.equal(registry.capabilities('test').streaming, false);
});

test('default registry keeps the test provider and registers OpenAI without a credential', () => {
  const registry = createLLMProviderRegistry(loadEnv());

  assert.equal(registry.has('test'), true);
  assert.equal(registry.has('openai'), true);
  assert.equal(registry.has('anthropic'), true);
  assert.equal(registry.capabilities('openai').chat, true);
  assert.equal(registry.capabilities('anthropic').chat, true);
});
