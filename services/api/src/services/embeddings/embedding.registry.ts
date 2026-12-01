import { EmbeddingError } from './embedding.errors.js';
import type { EmbeddingCapabilities, EmbeddingProvider } from './embedding.types.js';

export class EmbeddingProviderRegistry {
  private readonly providers = new Map<string, EmbeddingProvider>();

  register(provider: EmbeddingProvider): void {
    if (!provider.id || this.providers.has(provider.id)) {
      throw new EmbeddingError('EMBEDDING_PROVIDER_ERROR', 'Embedding provider ID is empty or already registered.');
    }
    this.providers.set(provider.id, provider);
  }

  get(id: string): EmbeddingProvider {
    const provider = this.providers.get(id);
    if (!provider) throw new EmbeddingError('EMBEDDING_PROVIDER_NOT_FOUND', 'Embedding provider is not registered.');
    return provider;
  }

  has(id: string): boolean { return this.providers.has(id); }
  list(): EmbeddingProvider[] { return [...this.providers.values()]; }
  capabilities(id: string): EmbeddingCapabilities { return this.get(id).getCapabilities(); }
}
