import type { RequestHandler } from 'express';

import { AppError } from '../errors/app-error.js';

export type ValidationTarget = 'body' | 'params' | 'query' | 'headers';
export type Validator = (value: unknown) => unknown;

export function validateRequest(target: ValidationTarget, validator: Validator): RequestHandler {
  return (request, _response, next) => {
    try {
      validator(request[target]);
      next();
    } catch (error) {
      next(error instanceof AppError ? error : AppError.validation('Validation failed', error));
    }
  };
}
