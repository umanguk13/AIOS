export type AIEngineFailureCode =
  | 'AI_VALIDATION_ERROR'
  | 'AI_ENGINE_AUTH_ERROR'
  | 'AI_OPERATION_NOT_FOUND'
  | 'AI_ENGINE_TIMEOUT'
  | 'AI_ENGINE_RATE_LIMITED'
  | 'AI_ENGINE_UNAVAILABLE'
  | 'MODEL_NOT_FOUND'
  | 'MODEL_DISABLED'
  | 'MODEL_INPUT_INVALID'
  | 'MODEL_INPUT_TOO_LARGE'
  | 'MODEL_OUTPUT_INVALID'
  | 'MODEL_EXECUTION_ERROR'
  | 'MODEL_TIMEOUT'
  | 'MODEL_CANCELLED'
  | 'MODEL_INTERNAL_ERROR';

export class AIEngineClientError extends Error {
  constructor(
    readonly code: AIEngineFailureCode,
    message: string,
    readonly statusCode?: number,
    readonly retryable = false
  ) {
    super(message);
    this.name = 'AIEngineClientError';
  }
}
