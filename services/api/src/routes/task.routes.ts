import { Router } from 'express';
import { AppError } from '../errors/app-error.js';
import type { ManualTaskService } from '../services/tasks/manual-task.service.js';
import { isUuid } from '../validation/basic.validation.js';

export function createTaskRouter(service: ManualTaskService): Router {
  const router = Router();
  router.get('/tasks', async (request, response, next) => {
    try {
      const data = await service.list(owner(request.context.userId), request.query);
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });
  router.post('/tasks', async (request, response, next) => {
    try {
      const data = await service.create(owner(request.context.userId), request.body);
      response.status(201).json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });
  router.patch('/tasks/:id', async (request, response, next) => {
    try {
      const data = await service.finish(owner(request.context.userId), request.params.id, request.body);
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });
  return router;
}

function owner(value: string | undefined): string {
  if (!isUuid(value)) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user context is required.');
  return value;
}
