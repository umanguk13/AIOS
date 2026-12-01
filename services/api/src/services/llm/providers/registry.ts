import type { ApiConfig } from '../../../config/env.js';
import { DeterministicTestLLMProvider } from './test.provider.js';
import { getOpenAIConfig } from './openai.config.js';
import { OpenAIProvider } from './openai.provider.js';
import { AnthropicProvider } from './anthropic.provider.js';
import { getAnthropicConfig } from './anthropic.config.js';
import { LLMProviderRegistry } from '../llm.registry.js';

export function createLLMProviderRegistry(config: ApiConfig): LLMProviderRegistry {
  const registry = new LLMProviderRegistry();
  registry.register(new DeterministicTestLLMProvider());
  registry.register(new OpenAIProvider(getOpenAIConfig(config)));
  registry.register(new AnthropicProvider(getAnthropicConfig(config)));
  return registry;
}
