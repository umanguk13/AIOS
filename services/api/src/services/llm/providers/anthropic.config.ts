import type { ApiConfig } from '../../../config/env.js';

export interface AnthropicProviderConfig {
  apiKey: string;
  defaultModel: string;
  defaultMaxTokens: number;
  requestTimeoutMs: number;
  maxRetries: number;
}

export function getAnthropicConfig(config: ApiConfig): AnthropicProviderConfig {
  return {
    apiKey: config.backend.anthropicApiKey,
    defaultModel: config.backend.anthropicDefaultModel,
    defaultMaxTokens: config.backend.anthropicDefaultMaxTokens,
    requestTimeoutMs: config.backend.anthropicRequestTimeout,
    maxRetries: config.backend.anthropicMaxRetries
  };
}
