import type { RequestHandler } from 'express';

import { AppError } from '../errors/app-error.js';

export const notFoundMiddleware: RequestHandler = (request, _response, next) => {
  next(AppError.notFound(`Route ${request.method} ${request.originalUrl} not found.`));
};
