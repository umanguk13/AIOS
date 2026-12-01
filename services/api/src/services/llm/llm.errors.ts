export type LLMErrorCode =
  | 'LLM_PROVIDER_NOT_FOUND'
  | 'LLM_PROVIDER_UNAVAILABLE'
  | 'LLM_AUTHENTICATION_ERROR'
  | 'LLM_RATE_LIMITED'
  | 'LLM_TIMEOUT'
  | 'LLM_INVALID_REQUEST'
  | 'LLM_UNSUPPORTED_CAPABILITY'
  | 'LLM_MODEL_NOT_FOUND'
  | 'LLM_CONTEXT_LIMIT_EXCEEDED'
  | 'LLM_OUTPUT_LIMIT_EXCEEDED'
  | 'LLM_ROUTING_CONFIGURATION_INVALID'
  | 'LLM_PROVIDER_ERROR'
  | 'LLM_RESPONSE_INVALID'
  | 'LLM_CANCELLED';

export class LLMError extends Error {
  constructor(
    readonly code: LLMErrorCode,
    message: string,
    readonly retryable = false,
    readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'LLMError';
  }
}
