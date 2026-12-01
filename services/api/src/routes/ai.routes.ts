import { Router } from 'express';

import { AppError } from '../errors/app-error.js';
import { AIEngineService } from '../services/ai-engine/ai-engine.service.js';
import type { AIEngineClient } from '../services/ai-engine/ai-engine.client.js';
import type { LLMService } from '../services/llm/llm.service.js';

export function createAIRouter(client: AIEngineClient, llm?: LLMService): Router {
  const router = Router();
  const service = new AIEngineService(client);

  if (llm) router.get('/ai/providers', (request, response) => {
    if (!request.context.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user context is required.');
    response.json({ success: true, data: { items: llm.describeAdapters() }, requestId: request.context.requestId });
  });

  router.post('/ai/test-inference', async (request, response, next) => {
    try {
      const body: unknown = request.body;
      const numbers = extractNumbers(body);
      const result = await service.executeTestInference(numbers, {
        requestId: request.context.requestId,
        userId: request.context.userId ?? null,
        projectId: readContextHeader(request.header('x-project-id')),
        conversationId: readContextHeader(request.header('x-conversation-id'))
      });

      response.json({
        success: true,
        data: {
          operation: 'test.inference',
          output: result.output,
          model: result.model,
          latencyMs: result.latencyMs,
          device: result.device
        },
        requestId: request.context.requestId
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function extractNumbers(body: unknown): number[] {
  if (!isRecord(body) || !Array.isArray(body.numbers) || body.numbers.length === 0 || body.numbers.length > 1000) {
    throw AppError.validation('numbers must be a non-empty array with at most 1000 values.');
  }
  if (!body.numbers.every((value): value is number => typeof value === 'number' && Number.isFinite(value))) {
    throw AppError.validation('numbers must contain only finite numeric values.');
  }
  return body.numbers;
}

function readContextHeader(value: string | undefined): string | null {
  return value && value.length <= 128 ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
