import { Router } from 'express';
import { AppError } from '../errors/app-error.js';
import type { MemoryService } from '../services/memories/memory.service.js';

export function createMemoryRouter(service: MemoryService): Router {
  const router = Router();

  router.get('/memories/overview', async (request, response, next) => {
    try {
      const data = await service.getOverview(authenticatedUserId(request.context.userId), {
        requestId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.post('/memories', async (request, response, next) => {
    try {
      const data = await service.createMemory(authenticatedUserId(request.context.userId), request.body, {
        requestId: request.context.requestId
      });
      response.status(201).json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.get('/memories', async (request, response, next) => {
    try {
      const data = await service.listMemories(authenticatedUserId(request.context.userId), request.query, {
        requestId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.get('/memories/:memoryId', async (request, response, next) => {
    try {
      const data = await service.getMemory(authenticatedUserId(request.context.userId), request.params.memoryId, {
        requestId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.patch('/memories/:memoryId', async (request, response, next) => {
    try {
      const data = await service.updateMemory(authenticatedUserId(request.context.userId), request.params.memoryId, request.body, {
        requestId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.post('/memories/:memoryId/archive', async (request, response, next) => {
    try {
      requireEmptyBody(request.body);
      const data = await service.archiveMemory(authenticatedUserId(request.context.userId), request.params.memoryId, {
        requestId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.post('/memories/:memoryId/restore', async (request, response, next) => {
    try {
      requireEmptyBody(request.body);
      const data = await service.restoreMemory(authenticatedUserId(request.context.userId), request.params.memoryId, {
        requestId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  return router;
}

function authenticatedUserId(userId: string | undefined): string {
  if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user context is required.');
  return userId;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function requireEmptyBody(body: unknown): void {
  if (body === undefined) return;
  if (!isRecord(body) || Object.keys(body).length !== 0) {
    throw new AppError(400, 'MEMORY_VALIDATION_ERROR', 'Memory status request body must be empty.');
  }
}
