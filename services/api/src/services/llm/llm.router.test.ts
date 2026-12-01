import test from 'node:test';
import assert from 'node:assert/strict';

import { LLMError } from './llm.errors.js';
import { LLMProviderRouter } from './llm.router.js';
import { LLMProviderRegistry } from './llm.registry.js';
import type { LLMProvider } from './llm.provider.js';
import type { LLMRequest, LLMResponse } from './llm.types.js';
import { DeterministicTestLLMProvider } from './providers/test.provider.js';

const request: LLMRequest = {
  requestId: 'router-test-1',
  messages: [{ role: 'user', content: 'Hello' }]
};

function provider(id: string, failure?: ConstructorParameters<typeof DeterministicTestLLMProvider>[0]): LLMProvider {
  const implementation = new DeterministicTestLLMProvider(failure);
  return {
    id,
    capabilities: implementation.capabilities,
    generate: (value: LLMRequest): Promise<LLMResponse> => implementation.generate(value).then((response) => ({ ...response, provider: id })),
    healthCheck: () => implementation.healthCheck()
  };
}

function router(primaryFailure: ConstructorParameters<typeof DeterministicTestLLMProvider>[0], fallbackFailure?: ConstructorParameters<typeof DeterministicTestLLMProvider>[0], enabled = true): LLMProviderRouter {
  const registry = new LLMProviderRegistry();
  registry.register(provider('openai', primaryFailure));
  registry.register(provider('anthropic', fallbackFailure));
  return new LLMProviderRouter(registry, {
    primaryProvider: 'openai',
    fallbackProvider: 'anthropic',
    fallbackEnabled: enabled,
    maxFallbackAttempts: 1
  });
}

test('router falls back once for transient provider failures', async () => {
  const result = await router('timeout').generate(request);

  assert.equal(result.provider, 'anthropic');
  assert.equal(result.metadata?.fallbackUsed, true);
  assert.equal(result.metadata?.attemptCount, 2);
});

test('router falls back once for rate limits', async () => {
  const result = await router('rate_limit').generate(request);

  assert.equal(result.provider, 'anthropic');
  assert.equal(result.metadata?.fallbackUsed, true);
  assert.equal(result.metadata?.attemptCount, 2);
});

test('router does not fallback authentication or invalid-request failures', async () => {
  await assert.rejects(() => router('authentication').generate(request), (error: LLMError) => error.code === 'LLM_AUTHENTICATION_ERROR');
  await assert.rejects(() => router('invalid_response').generate(request), (error: LLMError) => error.code === 'LLM_RESPONSE_INVALID');

  const registry = new LLMProviderRegistry();
  let fallbackCalls = 0;
  const invalidRequestProvider: LLMProvider = {
    id: 'openai',
    capabilities: new DeterministicTestLLMProvider().capabilities,
    generate: async () => { throw new LLMError('LLM_INVALID_REQUEST', 'Invalid request.'); }
  };
  const fallbackProvider: LLMProvider = {
    id: 'anthropic',
    capabilities: new DeterministicTestLLMProvider().capabilities,
    generate: async () => {
      fallbackCalls += 1;
      throw new Error('Fallback must not run.');
    }
  };
  registry.register(invalidRequestProvider);
  registry.register(fallbackProvider);
  const invalidRequestRouter = new LLMProviderRouter(registry, {
    primaryProvider: 'openai', fallbackProvider: 'anthropic', fallbackEnabled: true, maxFallbackAttempts: 1
  });
  await assert.rejects(() => invalidRequestRouter.generate(request), (error: LLMError) => error.code === 'LLM_INVALID_REQUEST');
  assert.equal(fallbackCalls, 0);
});

test('router respects disabled fallback and bounds both-provider failure', async () => {
  await assert.rejects(() => router('unavailable', undefined, false).generate(request), (error: LLMError) => error.code === 'LLM_PROVIDER_UNAVAILABLE');
  await assert.rejects(
    () => router('unavailable', 'unavailable').generate(request),
    (error: LLMError) => error.code === 'LLM_PROVIDER_UNAVAILABLE'
      && error.details?.attemptCount === 2
      && error.details?.primaryProvider === 'openai'
      && error.details?.fallbackProvider === 'anthropic'
  );
});

test('router uses the selected fallback model and does not expose internal routing metadata to providers', async () => {
  const registry = new LLMProviderRegistry();
  let fallbackModel: string | undefined;
  let leakedFallbackModels = false;
  const primary = provider('openai', 'timeout');
  const fallback: LLMProvider = {
    id: 'anthropic',
    capabilities: new DeterministicTestLLMProvider().capabilities,
    generate: async (request) => {
      fallbackModel = request.model;
      leakedFallbackModels = request.fallbackModels !== undefined;
      return {
        requestId: request.requestId, provider: 'anthropic', model: request.model ?? 'fallback-default',
        content: 'fallback response', finishReason: 'stop', latencyMs: 1
      };
    }
  };
  registry.register(primary);
  registry.register(fallback);
  const configured = new LLMProviderRouter(registry, {
    primaryProvider: 'openai', fallbackProvider: 'anthropic', fallbackEnabled: true, maxFallbackAttempts: 1
  });
  const result = await configured.generate({
    ...request,
    provider: 'openai',
    model: 'primary-model',
    fallbackModels: { anthropic: 'eligible-secondary-model' }
  });
  assert.equal(result.model, 'eligible-secondary-model');
  assert.equal(fallbackModel, 'eligible-secondary-model');
  assert.equal(leakedFallbackModels, false);
});
