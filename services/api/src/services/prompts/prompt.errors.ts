import { AppError, type AppErrorCode } from '../../errors/app-error.js';

export type PromptErrorCode = Extract<AppErrorCode, `PROMPT_${string}`>;

const statuses: Record<PromptErrorCode, number> = {
  PROMPT_NOT_FOUND: 404,
  PROMPT_DISABLED: 409,
  PROMPT_VERSION_NOT_FOUND: 404,
  PROMPT_VERSION_ARCHIVED: 409,
  PROMPT_VERSION_DEPRECATED: 409,
  PROMPT_NO_ACTIVE_VERSION: 409,
  PROMPT_VARIABLE_MISSING: 400,
  PROMPT_VARIABLE_INVALID: 400,
  PROMPT_UNKNOWN_VARIABLE: 400,
  PROMPT_TEMPLATE_INVALID: 400,
  PROMPT_SCHEMA_INVALID: 500,
  PROMPT_LOAD_FAILED: 500,
  PROMPT_PATH_INVALID: 500,
  PROMPT_SIZE_LIMIT_EXCEEDED: 413
};

export class PromptError extends AppError {
  constructor(code: PromptErrorCode, message: string) {
    super(statuses[code], code, message);
    this.name = 'PromptError';
  }
}