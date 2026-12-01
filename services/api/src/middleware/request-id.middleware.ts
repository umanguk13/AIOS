import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

const requestIdPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export const requestIdMiddleware: RequestHandler = (request, response, next) => {
  const supplied = request.header('x-request-id');
  const requestId = supplied && requestIdPattern.test(supplied) ? supplied : randomUUID();

  request.context = { requestId };
  response.setHeader('X-Request-ID', requestId);
  next();
};
