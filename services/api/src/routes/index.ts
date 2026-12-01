import { Router } from 'express';

import type { ApiConfig } from '../config/env.js';
import { RedisService } from '../services/redis.service.js';
import { AIEngineClient } from '../services/ai-engine/ai-engine.client.js';
import { createAIRouter } from './ai.routes.js';
import { createHealthRouter } from './health.routes.js';
import { createConversationRouter } from './conversation.routes.js';
import type { ConversationService } from '../services/conversations/conversation.service.js';
import { createConfiguredMemoryService } from '../services/memories/memory.factory.js';
import type { MemoryService } from '../services/memories/memory.service.js';
import { createMemoryRouter } from './memory.routes.js';
import { createOrchestratorRouter } from './orchestrator.routes.js';
import type { OrchestratorService } from '../services/orchestrator/orchestrator.service.js';
import { createConfiguredOrchestratorService } from '../services/orchestrator/orchestrator.factory.js';
import { createKnowledgeRouter } from './knowledge.routes.js';
import type { KnowledgeDocumentService } from '../services/knowledge/knowledge-document.service.js';
import { createConfiguredKnowledgeDocumentService } from '../services/knowledge/knowledge.factory.js';
import { createLogger } from '../logging/logger.js';
import type { KnowledgeDocumentProcessingService } from '../services/knowledge/knowledge-processing.service.js';
import { createConfiguredKnowledgeProcessingService } from '../services/knowledge/knowledge.factory.js';
import { createProjectRouter } from './project.routes.js';
import { createConfiguredProjectService } from '../services/projects/project.factory.js';
import type { ProjectService } from '../services/projects/project.service.js';
import { ManualTaskService } from '../services/tasks/manual-task.service.js';
import { getDatabaseModels } from '../database/sequelize.js';
import { createTaskRouter } from './task.routes.js';
import type { LLMService } from '../services/llm/llm.service.js';

export function createRouteRegistry(
  config: ApiConfig,
  redis: RedisService,
  conversationService: ConversationService,
  memoryService: MemoryService = createConfiguredMemoryService(config),
  orchestratorService?: OrchestratorService,
  sharedAIEngineClient?: AIEngineClient,
  knowledgeDocumentService?: KnowledgeDocumentService,
  knowledgeProcessingService?: KnowledgeDocumentProcessingService,
  projectService?: ProjectService,
  llmService?: LLMService
): Router {
  const router = Router();
  const aiClient = sharedAIEngineClient ?? new AIEngineClient(config);
  const configuredProjectService = projectService ?? createConfiguredProjectService();
  const configuredOrchestrator = orchestratorService
    ?? createConfiguredOrchestratorService(config, conversationService, memoryService, aiClient, undefined, configuredProjectService);
  const configuredKnowledgeService = knowledgeDocumentService
    ?? createConfiguredKnowledgeDocumentService(config, createLogger(config));
  const configuredProcessingService = knowledgeProcessingService
    ?? createConfiguredKnowledgeProcessingService(config, createLogger(config));
  router.use('/health', createHealthRouter(config, redis, aiClient));
  router.use('/api/health', createHealthRouter(config, redis, aiClient));
  const apiRouter = Router();
  apiRouter.use(createAIRouter(aiClient, llmService));
  apiRouter.use(createConversationRouter(conversationService));
  apiRouter.use(createMemoryRouter(memoryService));
  apiRouter.use(createOrchestratorRouter(configuredOrchestrator, () =>
    config.backend.nodeEnv === 'production' || config.backend.taskUnderstandingLlmEnabled
      ? [] : llmService?.localAssistantChoices(config.backend.orchestratorOutputMaxTokens) ?? []));
  apiRouter.use(createKnowledgeRouter(configuredKnowledgeService, configuredProcessingService));
  apiRouter.use(createProjectRouter(configuredProjectService));
  apiRouter.use(createTaskRouter(new ManualTaskService(getDatabaseModels())));
  router.use('/api/v1', apiRouter);
  return router;
}
