import type { ApiConfig } from '../../config/env.js';

export interface LLMConfig {
  defaultProvider: string;
  defaultModel: string;
  requestTimeoutMs: number;
  connectTimeoutMs: number;
}

export function getLLMConfig(config: ApiConfig): LLMConfig {
  return {
    defaultProvider: config.backend.llmDefaultProvider,
    defaultModel: config.backend.llmDefaultModel,
    requestTimeoutMs: config.backend.llmRequestTimeout,
    connectTimeoutMs: config.backend.llmConnectTimeout
  };
}
