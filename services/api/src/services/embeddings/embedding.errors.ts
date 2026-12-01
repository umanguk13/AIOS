export type EmbeddingErrorCode =
  | 'EMBEDDING_VALIDATION_ERROR'
  | 'EMBEDDING_AUTH_ERROR'
  | 'EMBEDDING_RATE_LIMITED'
  | 'EMBEDDING_TIMEOUT'
  | 'EMBEDDING_UNAVAILABLE'
  | 'EMBEDDING_INVALID_RESPONSE'
  | 'EMBEDDING_PROVIDER_NOT_FOUND'
  | 'EMBEDDING_UNSUPPORTED'
  | 'EMBEDDING_PROVIDER_ERROR'
  | 'EMBEDDING_MODEL_NOT_FOUND'
  | 'EMBEDDING_CONFLICT';

export class EmbeddingError extends Error {
  constructor(
    readonly code: EmbeddingErrorCode,
    message: string,
    readonly retryable = false
  ) {
    super(message);
    this.name = 'EmbeddingError';
  }
}
