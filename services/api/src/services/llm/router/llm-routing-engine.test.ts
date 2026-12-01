import test from 'node:test';
import assert from 'node:assert/strict';

import { LLMError } from '../llm.errors.js';
import { LLMProviderRegistry } from '../llm.registry.js';
import { LLMProviderRouter } from '../llm.router.js';
import type { LLMProvider } from '../llm.provider.js';
import type { LLMRequest, LLMResponse } from '../llm.types.js';
import { LLMService } from '../llm.service.js';
import { LLMRoutingEngine } from './llm-routing-engine.js';
import { createDefaultLLMRoutingConfiguration } from './llm-routing-rules.js';
import type { LLMModelProfile, LLMRoutingConfiguration } from './llm-routing.types.js';
import { DeterministicTestLLMProvider } from '../providers/test.provider.js';

const request: LLMRequest = {
  requestId: 'routing-test',
  messages: [{ role: 'user', content: 'short input' }]
};

function setup(profiles?: LLMModelProfile[], overrides: Partial<LLMRoutingConfiguration> = {}) {
  const registry = new LLMProviderRegistry();
  const calls = new Map<string, number>();
  for (const id of ['test', 'other']) {
    const implementation = new DeterministicTestLLMProvider();
    const provider: LLMProvider = {
      id,
      capabilities: implementation.capabilities,
      generate: async (value: LLMRequest): Promise<LLMResponse> => {
        calls.set(id, (calls.get(id) ?? 0) + 1);
        const result = await implementation.generate(value);
        return { ...result, provider: id, model: value.model ?? `${id}-model` };
      }
    };
    registry.register(provider);
  }
  const base = createDefaultLLMRoutingConfiguration(registry, 'test', 'test-model', { other: 'other-model' });
  const configuration: LLMRoutingConfiguration = {
    ...base,
    catalog: profiles ?? [
      { provider: 'test', model: 'test-model', capabilities: { ...registry.get('test').capabilities }, enabled: true, costTier: 'medium', latencyTier: 'medium', qualityTier: 'standard' },
      { provider: 'other', model: 'other-model', capabilities: { ...registry.get('other').capabilities }, enabled: true, costTier: 'low', latencyTier: 'low', qualityTier: 'advanced' }
    ],
    defaultRoute: profiles?.[0] ? { provider: profiles[0].provider, model: profiles[0].model } : base.defaultRoute,
    ...overrides
  };
  return { registry, calls, configuration, engine: new LLMRoutingEngine(registry, configuration) };
}

test('routes to configured default and respects explicit provider and model', () => {
  const { engine } = setup(undefined, { operations: { coding: { provider: 'other', model: 'other-model' } } });
  assert.deepEqual(
    [engine.route(request).provider, engine.route(request).model, engine.route(request).ruleId],
    ['test', 'test-model', 'default']
  );
  const explicitProvider = engine.route({ ...request, provider: 'test', operation: 'coding' });
  assert.equal(explicitProvider.provider, 'test');
  assert.equal(explicitProvider.ruleId, 'explicit-provider');
  const explicitModel = engine.route({ ...request, model: 'other-model' });
  assert.equal(explicitModel.provider, 'other');
  assert.equal(explicitModel.model, 'other-model');
  assert.equal(explicitModel.ruleId, 'explicit-model');
});

test('operation rules select configured models and unknown operations use the default', () => {
  const { engine } = setup(undefined, { operations: { coding: { provider: 'other', model: 'other-model' } } });
  assert.equal(engine.route({ ...request, operation: 'coding' }).provider, 'other');
  assert.equal(engine.route({ ...request, operation: 'unrecognized.operation' }).provider, 'test');
});

test('an unconfigured preference tier does not misreport itself as the selected rule', () => {
  const { registry } = setup();
  const configuration = createDefaultLLMRoutingConfiguration(registry, 'test', 'test-model', { other: 'other-model' });
  configuration.operations = { coding: { provider: 'other', model: 'other-model' } };
  const engine = new LLMRoutingEngine(registry, configuration);
  const result = engine.route({ ...request, operation: 'coding', routing: { priority: 'quality' } });
  assert.equal(result.provider, 'other');
  assert.equal(result.ruleId, 'operation.coding');
});

test('preferences select configured cost, latency, and quality tiers', () => {
  const { engine } = setup();
  assert.equal(engine.route({ ...request, routing: { priority: 'cost' } }).provider, 'other');
  assert.equal(engine.route({ ...request, routing: { priority: 'latency' } }).provider, 'other');
  assert.equal(engine.route({ ...request, routing: { priority: 'quality' } }).provider, 'other');
});

test('capability, context, and output constraints reject incompatible routes', () => {
  const { engine } = setup([
    { provider: 'test', model: 'small', capabilities: { ...capabilities() }, enabled: true, contextWindow: 20, maxOutputTokens: 10 }
  ], { defaultRoute: { provider: 'test', model: 'small' } });
  assert.throws(() => engine.route({ ...request, requiredCapabilities: ['vision'] }), (error: LLMError) => error.code === 'LLM_UNSUPPORTED_CAPABILITY');
  assert.throws(() => engine.route({ ...request, messages: [{ role: 'user', content: 'x'.repeat(100) }] }), (error: LLMError) => error.code === 'LLM_CONTEXT_LIMIT_EXCEEDED');
  assert.throws(() => engine.route({ ...request, parameters: { maxTokens: 11 } }), (error: LLMError) => error.code === 'LLM_OUTPUT_LIMIT_EXCEEDED');
});

test('unknown providers and models fail safely; disabled models are excluded', () => {
  const { engine } = setup();
  assert.throws(() => engine.route({ ...request, provider: 'missing' }), (error: LLMError) => error.code === 'LLM_PROVIDER_NOT_FOUND');
  assert.throws(() => engine.route({ ...request, model: 'unknown-model' }), (error: LLMError) => error.code === 'LLM_MODEL_NOT_FOUND');
  const disabled = setup([
    { provider: 'test', model: 'active', capabilities: { ...capabilities() }, enabled: true },
    { provider: 'test', model: 'disabled', capabilities: { ...capabilities() }, enabled: false }
  ], { defaultRoute: { provider: 'test', model: 'active' } });
  assert.throws(() => disabled.engine.route({ ...request, model: 'disabled' }), (error: LLMError) => error.code === 'LLM_MODEL_NOT_FOUND');
});

test('startup configuration rejects unknown providers, duplicate IDs, fake capabilities, and disabled defaults', () => {
  const { registry, configuration } = setup();
  const firstProfile = configuration.catalog[0];
  assert.throws(
    () => new LLMRoutingEngine(registry, { ...configuration, catalog: [{ ...firstProfile, provider: 'missing' }] }),
    (error: LLMError) => error.code === 'LLM_ROUTING_CONFIGURATION_INVALID'
  );
  assert.throws(
    () => new LLMRoutingEngine(registry, { ...configuration, catalog: [firstProfile, { ...firstProfile, provider: 'other' }] }),
    (error: LLMError) => error.code === 'LLM_ROUTING_CONFIGURATION_INVALID'
  );
  assert.throws(
    () => new LLMRoutingEngine(registry, {
      ...configuration,
      catalog: [{ ...firstProfile, capabilities: { ...firstProfile.capabilities, vision: true } }]
    }),
    (error: LLMError) => error.code === 'LLM_ROUTING_CONFIGURATION_INVALID'
  );
  assert.throws(
    () => new LLMRoutingEngine(registry, {
      ...configuration,
      catalog: [{ ...firstProfile, enabled: false }],
      defaultRoute: { provider: firstProfile.provider, model: firstProfile.model }
    }),
    (error: LLMError) => error.code === 'LLM_ROUTING_CONFIGURATION_INVALID'
  );
});

test('scores and tie-breaking are deterministic and follow catalog order', () => {
  const { engine, registry, configuration } = setup();
  const first = engine.route({ ...request, routing: { priority: 'quality' } });
  const second = engine.route({ ...request, routing: { priority: 'quality' } });
  assert.deepEqual(
    [first.provider, first.model, first.ruleId, first.reason, first.candidates],
    [second.provider, second.model, second.ruleId, second.reason, second.candidates]
  );
  const tiedProfiles = [
    { provider: 'test', model: 'disabled-default', capabilities: { ...registry.get('test').capabilities, chat: false }, enabled: true },
    { provider: 'other', model: 'other-model', capabilities: { ...registry.get('other').capabilities }, enabled: true },
    { provider: 'test', model: 'test-model', capabilities: { ...registry.get('test').capabilities }, enabled: true }
  ];
  const tied = new LLMRoutingEngine(registry, { ...configuration, catalog: tiedProfiles, defaultRoute: { provider: 'test', model: 'disabled-default' } });
  assert.equal(tied.route(request).provider, 'other');
});

test('routing failure makes zero provider calls through LLMService', async () => {
  const { registry, calls, configuration } = setup();
  const engine = new LLMRoutingEngine(registry, configuration);
  const llmService = new LLMService(registry, 'test', 'test-model', undefined, engine);
  await assert.rejects(
    () => llmService.generate({ ...request, requiredCapabilities: ['vision'] }),
    (error: LLMError) => error.code === 'LLM_UNSUPPORTED_CAPABILITY'
  );
  assert.equal([...calls.values()].reduce((total, count) => total + count, 0), 0);
});

test('LLMService routes to mocked OpenAI and Anthropic providers with safe decision metadata', async () => {
  const registry = new LLMProviderRegistry();
  const testProvider = new DeterministicTestLLMProvider();
  for (const [id, model] of [['openai', 'mock-openai'], ['anthropic', 'mock-anthropic']]) {
    registry.register({
      id,
      capabilities: testProvider.capabilities,
      generate: async (value): Promise<LLMResponse> => ({
        requestId: value.requestId,
        provider: id,
        model: value.model ?? model,
        content: 'mock response',
        finishReason: 'stop',
        latencyMs: 1
      })
    });
  }
  const configuration: LLMRoutingConfiguration = {
    defaultRoute: { provider: 'openai', model: 'mock-openai' },
    catalog: [
      { provider: 'openai', model: 'mock-openai', capabilities: { ...testProvider.capabilities }, enabled: true },
      { provider: 'anthropic', model: 'mock-anthropic', capabilities: { ...testProvider.capabilities }, enabled: true }
    ],
    operations: { reasoning: { provider: 'anthropic', model: 'mock-anthropic' } }
  };
  const router = new LLMProviderRouter(registry, { primaryProvider: 'openai', fallbackEnabled: false, maxFallbackAttempts: 0 });
  const llmService = new LLMService(registry, 'openai', 'mock-openai', router, new LLMRoutingEngine(registry, configuration));
  const openaiResult = await llmService.generate(request);
  const anthropicResult = await llmService.generate({ ...request, operation: 'reasoning' });

  assert.equal(openaiResult.provider, 'openai');
  assert.equal(openaiResult.metadata?.selectedProvider, 'openai');
  assert.equal(anthropicResult.provider, 'anthropic');
  assert.equal(anthropicResult.metadata?.selectedProvider, 'anthropic');
  assert.equal(anthropicResult.metadata?.routingRuleId, 'operation.reasoning');
  assert.equal(anthropicResult.content, 'mock response');
});

test('fallback runs after one route decision and does not trigger rerouting', async () => {
  const registry = new LLMProviderRegistry();
  const capabilities = new DeterministicTestLLMProvider().capabilities;
  let fallbackCalls = 0;
  registry.register({
    id: 'openai',
    capabilities,
    generate: async () => { throw new LLMError('LLM_TIMEOUT', 'Mock timeout.'); }
  });
  registry.register({
    id: 'anthropic',
    capabilities,
    generate: async (value): Promise<LLMResponse> => {
      fallbackCalls += 1;
      return { requestId: value.requestId, provider: 'anthropic', model: 'mock-anthropic', content: 'fallback response', finishReason: 'stop', latencyMs: 1 };
    }
  });
  const configuration: LLMRoutingConfiguration = {
    defaultRoute: { provider: 'openai', model: 'mock-openai' },
    catalog: [
      { provider: 'openai', model: 'mock-openai', capabilities: { ...capabilities }, enabled: true },
      { provider: 'anthropic', model: 'mock-anthropic', capabilities: { ...capabilities }, enabled: true }
    ]
  };
  class CountingRoutingEngine extends LLMRoutingEngine {
    routeCount = 0;
    override route(value: LLMRequest) {
      this.routeCount += 1;
      return super.route(value);
    }
  }
  const engine = new CountingRoutingEngine(registry, configuration);
  const router = new LLMProviderRouter(registry, {
    primaryProvider: 'openai', fallbackProvider: 'anthropic', fallbackEnabled: true, maxFallbackAttempts: 1
  });
  const result = await new LLMService(registry, 'openai', 'mock-openai', router, engine).generate(request);

  assert.equal(result.provider, 'anthropic');
  assert.equal(result.metadata?.fallbackUsed, true);
  assert.equal(result.metadata?.selectedProvider, 'openai');
  assert.equal(engine.routeCount, 1);
  assert.equal(fallbackCalls, 1);
});

function capabilities() {
  return { chat: true, streaming: false, vision: false, toolCalling: false, structuredOutput: false, embeddings: false } as const;
}
