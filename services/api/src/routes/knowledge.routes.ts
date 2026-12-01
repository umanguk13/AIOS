import { Router } from 'express';
import { AppError } from '../errors/app-error.js';
import type { KnowledgeDocumentService } from '../services/knowledge/knowledge-document.service.js';
import type { KnowledgeDocumentProcessingService } from '../services/knowledge/knowledge-processing.service.js';

export function createKnowledgeRouter(
  service: KnowledgeDocumentService,
  processingService?: KnowledgeDocumentProcessingService
): Router {
  const router = Router();

  for (const [path, list] of [['sources', 'listSources'], ['documents', 'listDocuments']] as const) {
    router.get(`/knowledge/${path}`, async (request, response, next) => {
      try {
        const userId = authenticatedUserId(request.context.userId);
        const requestId = request.context.requestId;
        const data = await service[list](userId, request.query, { userId, requestId, executionId: requestId });
        response.json({ success: true, data, requestId });
      } catch (error) { next(error); }
    });
  }

  router.post('/knowledge/sources', async (request, response, next) => {
    try {
      const ownerId = authenticatedUserId(request.context.userId);
      const data = await service.createSource(ownerId, request.body, {
        userId: ownerId,
        requestId: request.context.requestId,
        executionId: request.context.requestId
      });
      response.status(201).json({ success: true, data, requestId: request.context.requestId });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/knowledge/sources/:sourceId', async (request, response, next) => {
    try {
      const ownerId = authenticatedUserId(request.context.userId);
      const data = await service.updateSource(ownerId, request.params.sourceId, request.body, {
        userId: ownerId,
        requestId: request.context.requestId,
        executionId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) {
      next(error);
    }
  });

  router.post('/knowledge/sources/:sourceId/archive', async (request, response, next) => {
    try {
      const ownerId = authenticatedUserId(request.context.userId);
      if (!isRecord(request.body) || Object.keys(request.body).length) {
        throw new AppError(400, 'KNOWLEDGE_INVALID_INPUT', 'Source archive request body must be empty.');
      }
      const data = await service.archiveSource(ownerId, request.params.sourceId, {
        userId: ownerId,
        requestId: request.context.requestId,
        executionId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) {
      next(error);
    }
  });

  router.post('/knowledge/documents', async (request, response, next) => {
    try {
      const ownerId = authenticatedUserId(request.context.userId);
      const contentType = request.header('content-type') ?? '';
      const filename = request.header('x-knowledge-filename') ?? '';
      const sourceId = request.header('x-knowledge-source-id') ?? '';
      const documentId = request.header('x-knowledge-document-id') ?? undefined;
      if (!Buffer.isBuffer(request.body)) {
        throw new AppError(400, 'KNOWLEDGE_INVALID_INPUT', 'Document content must be sent as a raw request body.');
      }
      const data = await service.ingest(ownerId, {
        sourceId,
        ...(documentId === undefined ? {} : { documentId }),
        filename,
        contentType,
        content: request.body
      }, {
        userId: ownerId,
        requestId: request.context.requestId,
        executionId: request.context.requestId
      });

      response.status(data.idempotent ? 200 : data.status === 'PENDING' ? 202 : 201)
        .json({ success: true, data, requestId: request.context.requestId });
    } catch (error) {
      next(error);
    }

  });

  router.get('/knowledge/documents/:documentId', async (request, response, next) => {
    try {
      const ownerId = authenticatedUserId(request.context.userId);
      const data = await service.getDocumentDetail(ownerId, request.params.documentId, {
        userId: ownerId,
        requestId: request.context.requestId,
        executionId: request.context.requestId
      });
      response.json({ success: true, data, requestId: request.context.requestId });
    } catch (error) {
      next(error);
    }
  });

  if (processingService) {
    router.post('/knowledge/documents/:documentId/process', async (request, response, next) => {
      try {
        const ownerId = authenticatedUserId(request.context.userId);
        if (!isRecord(request.body)
          || Object.keys(request.body).some((key) => key !== 'documentVersionId')
          || typeof request.body.documentVersionId !== 'string') {
          throw new AppError(400, 'KNOWLEDGE_INVALID_INPUT', 'Document processing request is invalid.');
        }
        const data = await processingService.process(ownerId, {
          documentId: request.params.documentId,
          documentVersionId: request.body.documentVersionId
        }, {
          userId: ownerId,
          requestId: request.context.requestId,
          executionId: request.context.requestId
        });
        response.json({ success: true, data, requestId: request.context.requestId });
      } catch (error) {
        next(error);
      }
    });
  }

  return router;
}

function authenticatedUserId(userId: string | undefined): string {
  if (!userId) throw new AppError(401, 'KNOWLEDGE_UNAUTHORIZED', 'Authenticated user context is required.');
  return userId;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
