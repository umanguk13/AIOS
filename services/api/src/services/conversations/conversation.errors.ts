import { AppError, type AppErrorCode } from '../../errors/app-error.js';

export type ConversationErrorCode = Extract<AppErrorCode, `CONVERSATION_${string}`>;

const statusByCode: Partial<Record<ConversationErrorCode, number>> = {
  CONVERSATION_NOT_FOUND: 404,
  CONVERSATION_ACCESS_DENIED: 403,
  CONVERSATION_ARCHIVED: 409,
  CONVERSATION_INVALID: 400,
  CONVERSATION_MESSAGE_INVALID: 400,
  CONVERSATION_MESSAGE_TOO_LARGE: 413,
  CONVERSATION_CONTEXT_LIMIT: 413,
  CONVERSATION_GENERATION_FAILED: 503,
  CONVERSATION_GENERATION_IN_PROGRESS: 409,
  CONVERSATION_IDEMPOTENCY_CONFLICT: 409,
  CONVERSATION_CANCELLED: 499
};

export class ConversationError extends AppError {
  constructor(code: ConversationErrorCode, message: string, details?: unknown, readonly failureCode?: string) {
    super(statusByCode[code] ?? 500, code, message, details);
    this.name = 'ConversationError';
  }
}