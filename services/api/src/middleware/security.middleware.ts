import type { RequestHandler } from 'express';

export const securityHeadersMiddleware: RequestHandler = (_request, response, next) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  next();
};

export function createCorsMiddleware(origin: string): RequestHandler {
  return (request, response, next) => {
    const requestOrigin = request.header('origin');
    if (origin === '*' || (requestOrigin && requestOrigin === origin)) {
      response.setHeader('Access-Control-Allow-Origin', origin === '*' ? '*' : requestOrigin as string);
    }
    response.setHeader('Vary', 'Origin');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Request-ID');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');

    if (request.method === 'OPTIONS') {
      response.status(204).end();
      return;
    }

    next();
  };
}
