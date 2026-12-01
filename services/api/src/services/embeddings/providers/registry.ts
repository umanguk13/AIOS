import type { ApiConfig } from '../../../config/env.js';
import { EmbeddingProviderRegistry } from '../embedding.registry.js';
import { OpenAIEmbeddingProvider } from './openai-embedding.provider.js';
import { TestEmbeddingProvider } from './test-embedding.provider.js';

export function createEmbeddingProviderRegistry(config: ApiConfig): EmbeddingProviderRegistry {
  const registry = new EmbeddingProviderRegistry();
  registry.register(new TestEmbeddingProvider());
  registry.register(new OpenAIEmbeddingProvider({
    apiKey: config.backend.openaiEmbeddingApiKey,
    defaultModel: config.backend.openaiEmbeddingDefaultModel,
    requestTimeoutMs: config.backend.embeddingRequestTimeout,
    connectTimeoutMs: config.backend.embeddingConnectTimeout
  }));
  return registry;
}
