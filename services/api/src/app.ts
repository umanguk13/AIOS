import express, { type Express } from 'express';

import { loadEnv, type ApiConfig } from './config/env.js';
import { createErrorMiddleware } from './middleware/error.middleware.js';
import { createLoggingMiddleware } from './middleware/logging.middleware.js';
import { notFoundMiddleware } from './middleware/not-found.middleware.js';
import { requestIdMiddleware } from './middleware/request-id.middleware.js';
import { createCorsMiddleware, securityHeadersMiddleware } from './middleware/security.middleware.js';
import { createRouteRegistry } from './routes/index.js';
import { RedisService } from './services/redis.service.js';
import { createLogger } from './logging/logger.js';
import { createConfiguredPromptManager } from './services/prompts/prompt.factory.js';
import type { PromptManager } from './services/prompts/prompt.manager.js';
import type { ConversationService } from './services/conversations/conversation.service.js';
import { createConfiguredConversationService } from './services/conversations/conversation.factory.js';
import { createConfiguredLLMService } from './services/llm/llm.factory.js';
import { createAuthenticationMiddleware } from './middleware/authentication.middleware.js';
import { createConfiguredAuthenticationService } from './services/authentication/authentication.service.js';
import type { AuthenticationService } from './services/authentication/authentication.types.js';
import type { LLMService } from './services/llm/llm.service.js';
import type { MemoryService } from './services/memories/memory.service.js';
import { createConfiguredMemoryService } from './services/memories/memory.factory.js';
import { createConfiguredOrchestratorService } from './services/orchestrator/orchestrator.factory.js';
import { AIEngineClient } from './services/ai-engine/ai-engine.client.js';
import { createConfiguredKnowledgeDocumentService } from './services/knowledge/knowledge.factory.js';
import type { KnowledgeDocumentService } from './services/knowledge/knowledge-document.service.js';
import { createConfiguredKnowledgeProcessingService } from './services/knowledge/knowledge.factory.js';
import type { KnowledgeDocumentProcessingService } from './services/knowledge/knowledge-processing.service.js';
import type { ProjectService } from './services/projects/project.service.js';
import { createConfiguredProjectService } from './services/projects/project.factory.js';
import { getDatabaseModels } from './database/sequelize.js';
import { TrustedAuthenticationContextRegistry } from './services/authorization/authentication-context.registry.js';
import { createTrustedAuthorizationComposition } from './services/authorization/trusted-authorization.composition.js';

export interface AppDependencies {
  redis: RedisService;
  llmService: LLMService;
  promptManager: PromptManager;
  conversationService: ConversationService;
  authenticationService: AuthenticationService;
  memoryService: MemoryService;
  knowledgeDocumentService: KnowledgeDocumentService;
  knowledgeProcessingService: KnowledgeDocumentProcessingService;
  projectService: ProjectService;
}

export function createApp(
  config: ApiConfig = loadEnv(),
  dependencies: Partial<AppDependencies> = {}
): Express {
  const redis = dependencies.redis ?? new RedisService(config);
  const promptManager = dependencies.promptManager ?? createConfiguredPromptManager(config);
  const llmService = dependencies.llmService ?? createConfiguredLLMService(config, promptManager);
  const conversationService = dependencies.conversationService ?? createConfiguredConversationService(config, {
    promptManager,
    llmService
  });
  const authenticationService = dependencies.authenticationService ?? createConfiguredAuthenticationService(config);
  const memoryService = dependencies.memoryService ?? createConfiguredMemoryService(config);
  const projectService = dependencies.projectService ?? createConfiguredProjectService();
  const aiEngineClient = new AIEngineClient(config);
  const orchestratorService = createConfiguredOrchestratorService(config, conversationService, memoryService, aiEngineClient, llmService, projectService);
  const logger = createLogger(config);
  const knowledgeDocumentService = dependencies.knowledgeDocumentService
    ?? createConfiguredKnowledgeDocumentService(config, logger);
  const knowledgeProcessingService = dependencies.knowledgeProcessingService
    ?? createConfiguredKnowledgeProcessingService(config, logger);
  const authorizationContexts = new TrustedAuthenticationContextRegistry();
  const authorization = createTrustedAuthorizationComposition(
    getDatabaseModels(),
    authorizationContexts,
    config.backend.authorizationAuditRetentionDays ?? 365,
    logger
  );
  const app = express();
  app.locals.llmService = llmService;
  app.locals.authorization = authorization;
  const requestLogger = createLoggingMiddleware(logger);

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(createAuthenticationMiddleware(authenticationService, authorizationContexts));
  app.use(securityHeadersMiddleware);
  app.use(createCorsMiddleware(config.backend.corsOrigin));
  app.post('/api/v1/knowledge/documents', express.raw({
    type: () => true,
    limit: config.backend.ragMaxDocumentSize
  }));
  app.use(express.json({ limit: config.backend.bodyLimit }));
  app.use(express.urlencoded({ extended: false, limit: config.backend.bodyLimit }));
  app.use(requestLogger as never);
  app.use(createRouteRegistry(
    config,
    redis,
    conversationService,
    memoryService,
    orchestratorService,
    aiEngineClient,
    knowledgeDocumentService,
    knowledgeProcessingService,
    projectService,
    llmService
  ));
  app.use(notFoundMiddleware);
  app.use(createErrorMiddleware(logger));

  return app;
}
