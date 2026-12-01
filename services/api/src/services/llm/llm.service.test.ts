import test from 'node:test';
import assert from 'node:assert/strict';

import { LLMError } from './llm.errors.js';
import { LLMProviderRegistry } from './llm.registry.js';
import { LLMService, toAppError } from './llm.service.js';
import { DeterministicTestLLMProvider } from './providers/test.provider.js';
import { LLMRoutingEngine } from './router/llm-routing-engine.js';

function request() {
  return {
    requestId: 'llm-test-1',
    userId: null,
    projectId: null,
    conversationId: null,
    messages: [{ role: 'user' as const, content: 'Hello' }]
  };
}

function service(provider = new DeterministicTestLLMProvider()): LLMService {
  const registry = new LLMProviderRegistry();
  registry.register(provider);
  return new LLMService(registry);
}

test('explicit assistant choices respect local routing configuration and output budget, never adapter inventory alone', () => {
  const registry = new LLMProviderRegistry();
  const local = new DeterministicTestLLMProvider();
  registry.register(local);
  const profile = { provider: 'test', model: 'test-model', capabilities: local.capabilities, maxOutputTokens: 128 };
  for (const enabled of [true, false]) {
    const routing = new LLMRoutingEngine(registry, {
      catalog: [{ ...profile, enabled }, { ...profile, model: 'alternate', enabled: true }],
      defaultRoute: { provider: 'test', model: 'alternate' }
    });
    const llm = new LLMService(registry, 'test', 'alternate', undefined, routing);
    assert.deepEqual(llm.localAssistantChoices(128), enabled ? [{ provider: 'test', model: 'test-model' }] : []);
    assert.deepEqual(llm.localAssistantChoices(129), []);
  }
});

test('LLM service returns a normalized deterministic response', async () => {
  const result = await service().generate(request());

  assert.equal(result.provider, 'test');
  assert.equal(result.model, 'test-model');
  assert.equal(result.content, 'Test provider response: Hello');
  assert.equal(result.finishReason, 'stop');
  assert.deepEqual(result.usage, { inputTokens: 5, outputTokens: 5, totalTokens: 10 });
});

test('registry rejects duplicates and missing providers', () => {
  const registry = new LLMProviderRegistry();
  registry.register(new DeterministicTestLLMProvider());

  assert.throws(() => registry.register(new DeterministicTestLLMProvider()), (error: LLMError) => error.code === 'LLM_PROVIDER_ERROR');
  assert.throws(() => registry.get('missing'), (error: LLMError) => error.code === 'LLM_PROVIDER_NOT_FOUND');
});

test('service validates requests and normalizes provider failures', async () => {
  await assert.rejects(() => service().generate({ ...request(), messages: [] }), (error: LLMError) => error.code === 'LLM_INVALID_REQUEST');

  const failures = [
    ['timeout', 'LLM_TIMEOUT'],
    ['authentication', 'LLM_AUTHENTICATION_ERROR'],
    ['rate_limit', 'LLM_RATE_LIMITED'],
    ['unavailable', 'LLM_PROVIDER_UNAVAILABLE'],
    ['invalid_response', 'LLM_RESPONSE_INVALID']
  ] as const;

  for (const [failure, code] of failures) {
    await assert.rejects(
      () => service(new DeterministicTestLLMProvider(failure)).generate(request()),
      (error: LLMError) => error.code === code
    );
  }
});

test('unsupported capabilities and safe application error mapping are explicit', async () => {
  const provider = new DeterministicTestLLMProvider('unsupported_capability');
  const registry = new LLMProviderRegistry();
  registry.register(provider);
  const llmService = new LLMService(registry);

  await assert.rejects(() => llmService.generate(request()), (error: LLMError) => error.code === 'LLM_UNSUPPORTED_CAPABILITY');
  const appError = toAppError(new LLMError('LLM_TIMEOUT', 'private provider detail'));
  assert.equal(appError.code, 'LLM_TIMEOUT');
  assert.equal(appError.statusCode, 504);
});
