import type { ApiConfig } from '../../config/env.js';
import { LLMService } from './llm.service.js';
import { LLMProviderRouter } from './llm.router.js';
import { createLLMProviderRegistry } from './providers/registry.js';
import { LLMRoutingEngine } from './router/llm-routing-engine.js';
import { createConfiguredLLMRoutingConfiguration } from './router/llm-routing-rules.js';
import { createLogger } from '../../logging/logger.js';
import { createConfiguredPromptManager } from '../prompts/prompt.factory.js';
import type { PromptManager } from '../prompts/prompt.manager.js';

export function createConfiguredLLMService(config: ApiConfig, configuredPromptManager?: PromptManager): LLMService {
  const registry = createLLMProviderRegistry(config);
  const routingConfiguration = createConfiguredLLMRoutingConfiguration(
    registry,
    config.backend.llmDefaultProvider,
    config.backend.llmDefaultModel,
    {
      test: 'test-model',
      openai: config.backend.openaiDefaultModel,
      anthropic: config.backend.anthropicDefaultModel
    },
    config.backend.llmRoutingConfig
  );
  const routingEngine = new LLMRoutingEngine(registry, routingConfiguration);
  const router = new LLMProviderRouter(registry, {
    primaryProvider: config.backend.llmPrimaryProvider,
    fallbackProvider: config.backend.llmFallbackProvider || undefined,
    fallbackEnabled: config.backend.llmFallbackEnabled,
    maxFallbackAttempts: Math.min(config.backend.llmMaxFallbackAttempts, 1)
  });
  const promptManager = configuredPromptManager ?? createConfiguredPromptManager(config);
  return new LLMService(registry, config.backend.llmDefaultProvider, config.backend.llmDefaultModel, router, routingEngine, createLogger(config), promptManager);
}
