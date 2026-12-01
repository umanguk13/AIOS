import type { ErrorRequestHandler } from 'express';

import { AppError } from '../errors/app-error.js';
import { translateDatabaseError } from '../errors/database-error.js';
import type { Logger } from '../logging/logger.js';

export function createErrorMiddleware(logger: Logger): ErrorRequestHandler {
  return (error, request, response, _next) => {
    const translated = translateDatabaseError(error);
    const isMalformedBody = error instanceof SyntaxError
      && typeof error === 'object'
      && error !== null
      && 'status' in error
      && error.status === 400;
    const isKnowledgeBodyTooLarge = request.path === '/api/v1/knowledge/documents'
      && isRecord(error)
      && error.type === 'entity.too.large';
    const appError = translated ?? (isKnowledgeBodyTooLarge
      ? new AppError(413, 'KNOWLEDGE_DOCUMENT_TOO_LARGE', 'Document exceeds the configured size limit.')
      : error instanceof AppError
      ? error
      : isMalformedBody
        ? AppError.validation('Malformed request body.')
        : new AppError(500, 'INTERNAL_ERROR', 'Internal server error.', undefined, false));

    logger.error('HTTP request failed', {
      requestId: request.context.requestId,
      method: request.method,
      path: request.originalUrl,
      statusCode: appError.statusCode,
      error: error instanceof Error ? error.name : 'Unknown error'
    });

    response.status(appError.statusCode).json({
      success: false,
      error: {
        code: appError.code,
        message: appError.message,
        details: appError.details
      },
      requestId: request.context.requestId
    });
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}
