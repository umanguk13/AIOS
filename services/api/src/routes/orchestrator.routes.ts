import { Router } from 'express';
import { AppError } from '../errors/app-error.js';
import type { OrchestratorService } from '../services/orchestrator/orchestrator.service.js';
import type { AssistantChoice } from '../services/llm/llm.service.js';

export function createOrchestratorRouter(service: OrchestratorService, choices: () => AssistantChoice[] = () => []): Router {
  const router = Router();
  router.get('/ai/assistant-options', (request, response) => {
    if (!request.context.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user context is required.');
    response.set('Cache-Control', 'no-store').json({
      success: true, data: { choices: choices(), progressStreaming: true, tokenStreaming: false, cancellation: 'disconnect' },
      requestId: request.context.requestId
    });
  });
  router.post('/ai/orchestrate', async (request, response, next) => {
    const cancellation = new AbortController();
    const cancelIfDisconnected = (): void => {
      if (!response.writableEnded) cancellation.abort();
    };
    request.once('aborted', cancelIfDisconnected);
    response.once('close', cancelIfDisconnected);
    const requestId = request.context.requestId;
    const stream = request.accepts(['application/json', 'application/x-ndjson']) === 'application/x-ndjson';
    function frame(value: Record<string, unknown>): void {
      if (response.destroyed || response.writableEnded || cancellation.signal.aborted) return;
      if (!response.headersSent) {
        response.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
      }
      response.write(`${JSON.stringify({ ...value, requestId })}\n`);
    }
    try {
      if (!request.context.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user context is required.');
      const body = requestBody(request.body);
      if (typeof body.conversationId !== 'string' || typeof body.content !== 'string') {
        throw AppError.validation('conversationId and content must be strings.');
      }
      if (!body.content.trim()) throw AppError.validation('content must be a non-empty string.');
      if (body.clarificationId !== undefined && (typeof body.clarificationId !== 'string'
        || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(body.clarificationId))) {
        throw AppError.validation('clarificationId must be a bounded safe identifier.');
      }
      const choice = body.choice === undefined ? undefined : authorizedChoice(body.choice, choices());
      const suppliedIdempotencyKey = request.header('Idempotency-Key');
      if (suppliedIdempotencyKey !== undefined && !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(suppliedIdempotencyKey)) {
        throw AppError.validation('Idempotency-Key must be 1-128 safe characters.');
      }
      const data = await service.orchestrate({
        userId: request.context.userId,
        requestId: request.context.requestId,
        idempotencyKey: suppliedIdempotencyKey ?? request.context.requestId,
        conversationId: body.conversationId,
        content: body.content,
        clarificationId: body.clarificationId,
        ...(choice ? { choice } : {}),
        ...(stream ? { onProgress: (stage) => frame({ type: 'stage', stage }) } : {}),
        signal: cancellation.signal
      });
      if (response.destroyed || cancellation.signal.aborted) return;
      if (stream) {
        frame({ type: 'result', data });
        response.end();
      } else response.json({ success: true, data, requestId });
    } catch (error) {
      if (response.destroyed || cancellation.signal.aborted) return;
      if (!response.headersSent) return next(error);
      const safe = error instanceof AppError && error.isOperational ? error : new AppError(500, 'INTERNAL_ERROR', 'Internal server error.');
      frame({ type: 'error', error: { code: safe.code, message: safe.message } });
      response.end();
    } finally {
      request.off('aborted', cancelIfDisconnected);
      response.off('close', cancelIfDisconnected);
    }
  });
  return router;
}

function requestBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw AppError.validation('Request body must be a JSON object.');
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !['conversationId', 'content', 'clarificationId', 'choice'].includes(key))) {
    throw AppError.validation('Request body contains unsupported fields.');
  }

  return body;
}

function authorizedChoice(value: unknown, choices: AssistantChoice[]): AssistantChoice {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2
    || !('provider' in value) || !('model' in value)) throw AppError.validation('choice must contain only provider and model.');
  const selected = choices.find(({ provider, model }) => provider === value.provider && model === value.model);
  if (!selected) throw AppError.validation('The selected assistant choice is unavailable.');
  return selected;
}
