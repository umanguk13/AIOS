import type { ApiConfig } from '../../config/env.js';
import { createLogger } from '../../logging/logger.js';
import type { ConversationService } from '../conversations/conversation.service.js';
import type { ProjectService } from '../projects/project.service.js';
import type { MemoryContextService } from '../memories/memory.types.js';
import { AIEngineClient } from '../ai-engine/ai-engine.client.js';
import { RegisteredNeuralModelExecutor } from '../ai-engine/neural-model.executor.js';
import { createConfiguredEmbeddingService } from '../embeddings/embedding.factory.js';
import { createConfiguredLLMService } from '../llm/llm.factory.js';
import type { LLMService } from '../llm/llm.service.js';
import { OrchestratorService } from './orchestrator.service.js';
import { LLMTaskUnderstandingProvider } from './llm-task-understanding.provider.js';
import { TaskUnderstandingService } from './task-understanding.service.js';

export function createConfiguredOrchestratorService(
  config: ApiConfig,
  conversations: ConversationService,
  memories: MemoryContextService,
  aiEngineClient = new AIEngineClient(config),
  llmService: Pick<LLMService, 'generate'> = createConfiguredLLMService(config),
  projectContextService?: Pick<ProjectService, 'getProject'>
): OrchestratorService {
  const logger = createLogger(config);
  return new OrchestratorService(conversations, memories, {
    timeoutMs: config.backend.orchestratorTimeoutMs,
    maxMemoryItems: config.backend.orchestratorMemoryMaxItems,
    maxMemoryContextCharacters: config.backend.orchestratorMemoryMaxCharacters,
    maxMessageCharacters: config.backend.conversationMaxMessageCharacters,
    contextMaxTokens: config.backend.orchestratorContextMaxTokens,
    outputMaxTokens: config.backend.orchestratorOutputMaxTokens,
    memoryMaxTokens: config.backend.orchestratorMemoryMaxTokens,
    historyMaxTokens: config.backend.orchestratorHistoryMaxTokens
  }, logger, undefined, new RegisteredNeuralModelExecutor(aiEngineClient), createConfiguredEmbeddingService(config),
  createConfiguredTaskUnderstandingService(config, llmService, logger), projectContextService);
}

export function createConfiguredTaskUnderstandingService(
  config: ApiConfig,
  llmService: Pick<LLMService, 'generate'>,
  logger = createLogger(config)
): TaskUnderstandingService {
  const provider = config.backend.taskUnderstandingLlmEnabled
    ? new LLMTaskUnderstandingProvider(llmService)
    : undefined;
  return new TaskUnderstandingService(
    provider,
    logger,
    config.backend.conversationMaxMessageCharacters,
    config.backend.taskUnderstandingLlmTimeoutMs
  );
}
