import type { ApiConfig } from '../../config/env.js';
import { getDatabaseModels } from '../../database/sequelize.js';
import { EmbeddingService } from './embedding.service.js';
import { MemoryEmbeddingRepository } from './memory-embedding.repository.js';
import { createEmbeddingProviderRegistry } from './providers/registry.js';

export function createConfiguredEmbeddingService(config: ApiConfig): EmbeddingService {
  return new EmbeddingService(
    createEmbeddingProviderRegistry(config),
    config.backend.embeddingDefaultProvider,
    config.backend.embeddingDefaultModel,
    {
      maxBatchSize: config.backend.embeddingMaxBatchSize,
      maxInputLength: config.backend.embeddingMaxInputLength,
      requestTimeoutMs: config.backend.embeddingRequestTimeout,
      maxRetries: config.backend.embeddingMaxRetries,
      defaultDimensions: 16
    },
    new MemoryEmbeddingRepository(getDatabaseModels())
  );
}
