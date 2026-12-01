import { Router } from 'express';

import type { ApiConfig } from '../config/env.js';
import { HealthService } from '../services/health.service.js';
import { RedisService } from '../services/redis.service.js';
import type { AIEngineClient } from '../services/ai-engine/ai-engine.client.js';

export function createHealthRouter(config: ApiConfig, redis: RedisService, aiClient: AIEngineClient): Router {
  const router = Router();
  const health = new HealthService(config, redis, aiClient);

  router.get('/', (request, response) => {
    response.json({
      success: true,
      data: { status: 'ok', service: 'api', environment: config.backend.nodeEnv },
      requestId: request.context.requestId
    });
  });

  router.get('/live', (request, response) => {
    response.json({
      success: true,
      data: { status: 'ok' },
      requestId: request.context.requestId
    });
  });

  router.get('/ready', async (request, response, next) => {
    try {
      const readiness = await health.checkReadiness();
      response.status(readiness.ready ? 200 : 503).json({
        success: readiness.ready,
        data: {
          status: readiness.ready ? 'ready' : 'not_ready',
          dependencies: readiness.dependencies
        },
        requestId: request.context.requestId
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
