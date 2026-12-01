import type { ApiConfig } from '../../../config/env.js';

export interface OpenAIProviderConfig {
  apiKey: string;
  defaultModel: string;
  requestTimeoutMs: number;
  maxRetries: number;
}

export function getOpenAIConfig(config: ApiConfig): OpenAIProviderConfig {
  return {
    apiKey: config.backend.openaiApiKey,
    defaultModel: config.backend.openaiDefaultModel,
    requestTimeoutMs: config.backend.openaiRequestTimeout,
    maxRetries: config.backend.openaiMaxRetries
  };
}
