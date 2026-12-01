import { Router } from 'express';
import { AppError } from '../errors/app-error.js';
import type { ConversationService } from '../services/conversations/conversation.service.js';
import type { ConversationStatus } from '../database/models/conversation.model.js';

export function createConversationRouter(service: ConversationService): Router {
  const router = Router();

  router.post('/conversations', async (request, response, next) => {
    try {
      const body = requestBody(request.body, ['projectId', 'title', 'metadata']);
      const data = await service.createConversation({
        userId: authenticatedUserId(request.context.userId),
        ...(body.projectId === undefined ? {} : { projectId: body.projectId as string | null }),
        ...(body.title === undefined ? {} : { title: body.title as string | null }),
        ...(body.metadata === undefined ? {} : { metadata: body.metadata as Record<string, unknown> })
      });
      response.status(201).json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.get('/conversations', async (request, response, next) => {
    try {
      const status = queryString(request.query.status);
      const q = queryString(request.query.q);
      if (status !== undefined && status !== 'active' && status !== 'archived') throw AppError.validation('status must be active or archived.');
      const data = await service.listConversations(authenticatedUserId(request.context.userId), {
        ...(q === undefined ? {} : { q }),
        ...(status === undefined ? {} : { status: status as ConversationStatus }),
        ...(queryString(request.query.projectId) === undefined ? {} : { projectId: queryString(request.query.projectId) }),
        ...(queryNumber(request.query.limit) === undefined ? {} : { limit: queryNumber(request.query.limit) }),
        ...(queryString(request.query.cursor) === undefined ? {} : { cursor: queryString(request.query.cursor) })
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.get('/conversations/:conversationId', async (request, response, next) => {
    try {
      const data = await service.getConversation(authenticatedUserId(request.context.userId), request.params.conversationId);
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.patch('/conversations/:conversationId', async (request, response, next) => {
    try {
      const body = requestBody(request.body, ['title', 'metadata']);
      const data = await service.updateConversation(authenticatedUserId(request.context.userId), request.params.conversationId, {
        ...(body.title === undefined ? {} : { title: body.title as string | null }),
        ...(body.metadata === undefined ? {} : { metadata: body.metadata as Record<string, unknown> })
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.get('/conversations/:conversationId/messages', async (request, response, next) => {
    try {
      const data = await service.getConversationMessages(authenticatedUserId(request.context.userId), request.params.conversationId, {
        ...(queryNumber(request.query.limit) === undefined ? {} : { limit: queryNumber(request.query.limit) }),
        ...(queryString(request.query.cursor) === undefined ? {} : { cursor: queryString(request.query.cursor) })
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.post('/conversations/:conversationId/messages', async (request, response, next) => {
    try {
      const body = requestBody(request.body, ['content']);
      if (typeof body.content !== 'string') throw AppError.validation('content must be a string.');
      const data = await service.sendMessage({
        userId: authenticatedUserId(request.context.userId),
        conversationId: request.params.conversationId,
        requestId: request.context.requestId,
        content: body.content
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.put('/conversations/:conversationId/messages/:messageId/feedback', async (request, response, next) => {
    try {
      const body = requestBody(request.body, ['rating']);
      const data = await service.setMessageFeedback(authenticatedUserId(request.context.userId),
        request.params.conversationId, request.params.messageId, body.rating);
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  router.post('/conversations/:conversationId/archive', async (request, response, next) => {
    try {
      if (request.body !== undefined && Object.keys(requestBody(request.body, [])).length) throw AppError.validation('Archive request body must be empty.');
      const data = await service.archiveConversation(authenticatedUserId(request.context.userId), request.params.conversationId);
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) { next(error); }
  });

  return router;
}

function authenticatedUserId(userId: string | undefined): string {
  if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user context is required.');
  return userId;
}

function requestBody(value: unknown, allowedKeys: string[]): Record<string, unknown> {
  if (!isRecord(value)) throw AppError.validation('Request body must be a JSON object.');
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) throw AppError.validation('Request body contains unsupported fields.');
  return value;
}

function queryString(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.length) throw AppError.validation('Query parameter must be a non-empty string.');
  return value;
}

function queryNumber(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw AppError.validation('limit must be a positive integer.');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) throw AppError.validation('limit must be a positive integer.');
  return parsed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
