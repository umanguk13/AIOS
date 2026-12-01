import { LLMError } from './llm.errors.js';
import { LLMProviderRegistry } from './llm.registry.js';
import type { LLMRequest, LLMResponse } from './llm.types.js';

export interface LLMRouterConfig {
  primaryProvider: string;
  fallbackProvider?: string;
  fallbackEnabled: boolean;
  maxFallbackAttempts: number;
}

export class LLMProviderRouter {
  constructor(
    private readonly registry: LLMProviderRegistry,
    private readonly config: LLMRouterConfig
  ) {}

  async generate(request: LLMRequest, onFallback?: () => void): Promise<LLMResponse> {
    const { fallbackModels, ...providerRequest } = request;
    const primaryProvider = request.provider ?? this.config.primaryProvider;
    const fallbackProvider = this.config.fallbackEnabled ? this.config.fallbackProvider : undefined;
    const providers = [primaryProvider];
    const fallbackIsRoutable = request.fallbackModels === undefined
      || (fallbackProvider !== undefined && request.fallbackModels[fallbackProvider] !== undefined);
    if (fallbackProvider && fallbackProvider !== primaryProvider && this.config.maxFallbackAttempts > 0 && fallbackIsRoutable) {
      providers.push(fallbackProvider);
    }

    let lastError: LLMError | undefined;
    for (let index = 0; index < Math.min(providers.length, 2); index += 1) {
      if (request.signal?.aborted) throw new LLMError('LLM_CANCELLED', 'LLM request was cancelled.');
      if (index > 0) onFallback?.();
      const providerId = providers[index];
      try {
        const provider = this.registry.get(providerId);
        if (!provider.capabilities.chat) {
          throw new LLMError('LLM_UNSUPPORTED_CAPABILITY', `Provider '${providerId}' does not support chat generation.`);
        }
        const response = await provider.generate({
          ...providerRequest,
          provider: providerId,
          ...(index > 0 ? { model: fallbackModels?.[providerId] ?? request.model } : {})
        });
        validateResponse(response, request.requestId, providerId);
        if (index > 0) {
          return {
            ...response,
            metadata: {
              ...response.metadata,
              primaryProvider,
              finalProvider: providerId,
              fallbackUsed: true,
              attemptCount: index + 1
            }
          };
        }
        return response;
      } catch (error) {
        lastError = error instanceof LLMError ? error : new LLMError('LLM_PROVIDER_ERROR', 'LLM provider failed.');
        if (index === 1) {
          throw new LLMError(lastError.code, lastError.message, lastError.retryable, {
            ...lastError.details,
            primaryProvider,
            fallbackProvider,
            attemptCount: 2
          });
        }
        if (!canFallback(lastError) || providers.length === 1) throw lastError;
      }
    }
    throw lastError ?? new LLMError('LLM_PROVIDER_ERROR', 'No LLM provider attempt was made.');
  }
}

function canFallback(error: LLMError): boolean {
  return error.code === 'LLM_PROVIDER_UNAVAILABLE' || error.code === 'LLM_TIMEOUT' || error.code === 'LLM_RATE_LIMITED';
}

function validateResponse(response: LLMResponse, requestId: string, providerId: string): void {
  if (!response || response.requestId !== requestId || response.provider !== providerId || !response.model || typeof response.content !== 'string' || !Number.isFinite(response.latencyMs)) {
    throw new LLMError('LLM_RESPONSE_INVALID', 'LLM provider returned an invalid normalized response.');
  }
}
