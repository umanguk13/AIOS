import { LLMError } from './llm.errors.js';
import type { LLMProvider } from './llm.provider.js';

export class LLMProviderRegistry {
  private readonly providers = new Map<string, LLMProvider>();

  register(provider: LLMProvider): void {
    if (this.providers.has(provider.id)) {
      throw new LLMError('LLM_PROVIDER_ERROR', `LLM provider '${provider.id}' is already registered.`);
    }
    this.providers.set(provider.id, provider);
  }

  get(id: string): LLMProvider {
    const provider = this.providers.get(id);
    if (!provider) {
      throw new LLMError('LLM_PROVIDER_NOT_FOUND', `LLM provider '${id}' is not registered.`);
    }
    return provider;
  }

  has(id: string): boolean { return this.providers.has(id); }
  list(): LLMProvider[] { return [...this.providers.values()]; }
  capabilities(id: string) { return this.get(id).capabilities; }
}
