import type { ApiConfig } from '../../config/env.js';
import { getDatabaseModels } from '../../database/sequelize.js';
import { createLogger } from '../../logging/logger.js';
import { createConfiguredLLMService } from '../llm/llm.factory.js';
import type { LLMService } from '../llm/llm.service.js';
import { createConfiguredPromptManager } from '../prompts/prompt.factory.js';
import type { PromptManager } from '../prompts/prompt.manager.js';
import { ConversationRepository, type ConversationRepositoryPort } from './conversation.repository.js';
import { ConversationService } from './conversation.service.js';

export interface ConversationServiceDependencies {
  repository?: ConversationRepositoryPort;
  promptManager?: PromptManager;
  llmService?: LLMService;
}

export function createConfiguredConversationService(config: ApiConfig, dependencies: ConversationServiceDependencies = {}): ConversationService {
  const promptManager = dependencies.promptManager ?? createConfiguredPromptManager(config);
  const llmService = dependencies.llmService ?? createConfiguredLLMService(config, promptManager);
  const repository = dependencies.repository ?? new ConversationRepository(getDatabaseModels());
  return new ConversationService(repository, promptManager, llmService, {
    defaultPageSize: config.backend.conversationDefaultPageSize,
    maxPageSize: config.backend.conversationMaxPageSize,
    maxMessageCharacters: config.backend.conversationMaxMessageCharacters,
    maxAssistantCharacters: config.backend.conversationMaxAssistantCharacters,
    maxHistoryMessages: config.backend.conversationMaxHistoryMessages,
    maxContextCharacters: config.backend.conversationMaxContextCharacters,
    maxMetadataBytes: config.backend.conversationMaxMetadataBytes
  }, createLogger(config));
}