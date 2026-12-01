import { Router } from 'express';
import { AppError } from '../errors/app-error.js';
import type { ProjectService } from '../services/projects/project.service.js';

export function createProjectRouter(service: ProjectService): Router {
  const router = Router();

  router.get('/projects', async (request, response, next) => {
    try {
      const data = await service.listProjects(authenticatedUserId(request.context.userId), request.query);
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.post('/projects', async (request, response, next) => {
    try {
      const data = await service.createProject(authenticatedUserId(request.context.userId), request.body);
      response.status(201).json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.get('/projects/:projectId', async (request, response, next) => {
    try {
      const data = await service.getProject(authenticatedUserId(request.context.userId), request.params.projectId);
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.patch('/projects/:projectId', async (request, response, next) => {
    try {
      const data = await service.updateProject(
        authenticatedUserId(request.context.userId),
        request.params.projectId,
        request.body
      );
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.post('/projects/:projectId/archive', async (request, response, next) => {
    try {
      requireEmptyBody(request.body);
      const data = await service.setProjectStatus(
        authenticatedUserId(request.context.userId),
        request.params.projectId,
        'archived'
      );
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.post('/projects/:projectId/restore', async (request, response, next) => {
    try {
      requireEmptyBody(request.body);
      const data = await service.setProjectStatus(
        authenticatedUserId(request.context.userId),
        request.params.projectId,
        'active'
      );
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  return router;
}

function authenticatedUserId(userId: string | undefined): string {
  if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user context is required.');
  return userId;
}

function requireEmptyBody(body: unknown): void {
  if (body === undefined) return;
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 0) {
    throw new AppError(400, 'PROJECT_VALIDATION_ERROR', 'Project status request body must be empty.');
  }
}
