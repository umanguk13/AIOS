import type {
  LLMProviderCapabilities,
  LLMProviderHealth,
  LLMRequest,
  LLMResponse
} from './llm.types.js';

export interface LLMProvider {
  readonly id: string;
  readonly capabilities: LLMProviderCapabilities;

  generate(request: LLMRequest): Promise<LLMResponse>;
  healthCheck?(): Promise<LLMProviderHealth>;
}
