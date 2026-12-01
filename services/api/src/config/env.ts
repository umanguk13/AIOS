import 'dotenv/config';

import { getConfig, type AppConfig } from '@aios/config';

export interface ApiConfig extends AppConfig {
  backend: AppConfig['backend'] & {
    bodyLimit: string;
    corsOrigin: string;
    redisEnabled: boolean;
    aiEngineTimeout: number;
    aiEngineConnectTimeout: number;
    aiEngineEnabled: boolean;
    aiEngineInternalToken: string;
    aiEngineAuthEnabled: boolean;
    llmDefaultProvider: string;
    llmDefaultModel: string;
    llmRequestTimeout: number;
    llmConnectTimeout: number;
    openaiApiKey: string;
    openaiDefaultModel: string;
    openaiRequestTimeout: number;
    openaiMaxRetries: number;
    anthropicApiKey: string;
    anthropicDefaultModel: string;
    anthropicDefaultMaxTokens: number;
    anthropicRequestTimeout: number;
    anthropicMaxRetries: number;
    llmPrimaryProvider: string;
    llmFallbackProvider: string;
    llmFallbackEnabled: boolean;
    llmMaxFallbackAttempts: number;
    llmRoutingConfig: string;
    taskUnderstandingLlmEnabled: boolean;
    taskUnderstandingLlmTimeoutMs: number;
    taskUnderstandingLiveEvaluationEnabled: boolean;
    promptRootDir: string;
    promptMaxDefinitionBytes: number;
    promptMaxMessageBytes: number;
    promptMaxVariables: number;
    promptMaxRenderedBytes: number;
    conversationDefaultPageSize: number;
    conversationMaxPageSize: number;
    conversationMaxMessageCharacters: number;
    conversationMaxAssistantCharacters: number;
    conversationMaxHistoryMessages: number;
    conversationMaxContextCharacters: number;
    conversationMaxMetadataBytes: number;
    orchestratorTimeoutMs: number;
    orchestratorMemoryMaxItems: number;
    orchestratorMemoryMaxCharacters: number;
    orchestratorContextMaxTokens: number;
    orchestratorOutputMaxTokens: number;
    orchestratorMemoryMaxTokens: number;
    orchestratorHistoryMaxTokens: number;
    developmentAuthEnabled: boolean;
    authorizationAuditRetentionDays?: number;
    shutdownTimeoutMs: number;
    memoryMaxItems: number;
    memoryMaxValueSize: number;
    memoryMaxDescriptionSize: number;
    memoryMaxMetadataSize: number;
    knowledgeStorageRoot: string;
    knowledgeMaxProcessingBytes: number;
    knowledgeMaxTextChars: number;
    knowledgeMaxChunks: number;
    knowledgeMaxChunkChars: number;
    knowledgeChunkOverlapChars: number;
    knowledgeMaxMetadataBytes: number;
    knowledgeMaxJsonDepth: number;
    knowledgeMaxJsonArrayItems: number;
    knowledgeMaxCsvRows: number;
    knowledgeMaxCsvColumns: number;
    knowledgeProcessingTimeoutMs: number;
    embeddingDefaultProvider: string;
    embeddingDefaultModel: string;
    embeddingRequestTimeout: number;
    embeddingConnectTimeout: number;
    embeddingMaxBatchSize: number;
    embeddingMaxInputLength: number;
    embeddingMaxRetries: number;
    openaiEmbeddingApiKey: string;
    openaiEmbeddingDefaultModel: string;
  };
}

function getNumber(name: string, fallback: number): number {
  const rawValue = process.env[name];
  if (rawValue === undefined || rawValue === '') return fallback;
  const value = Number(rawValue);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Environment variable ${name} must be a non-negative number.`);
  }
  return value;
}

function getPositiveInteger(name: string, fallback: number): number {
  const value = getNumber(name, fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Environment variable ${name} must be a positive safe integer.`);
  return value;
}

function getBoundedPositiveInteger(name: string, fallback: number, maximum: number): number {
  const value = getPositiveInteger(name, fallback);
  if (value > maximum) throw new Error(`Environment variable ${name} must not exceed ${maximum}.`);
  return value;
}

function getBoundedNonNegativeInteger(name: string, fallback: number, maximum: number): number {
  const value = getNumber(name, fallback);
  if (!Number.isSafeInteger(value) || value > maximum) {
    throw new Error(`Environment variable ${name} must be a non-negative safe integer not exceeding ${maximum}.`);
  }
  return value;
}

function getString(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function getBoolean(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
}

function getStrictBoolean(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  if (['true', '1', 'yes', 'on'].includes(value.toLowerCase())) return true;
  if (['false', '0', 'no', 'off'].includes(value.toLowerCase())) return false;
  throw new Error(`Environment variable ${name} must be a boolean.`);
}

export function loadEnv(): ApiConfig {
  const config = getConfig();
  const nodeEnv = config.backend.nodeEnv;
  const conversationMaxContextCharacters = getPositiveInteger('CONVERSATION_MAX_CONTEXT_CHARACTERS', 100000);

  if (nodeEnv === 'production' && config.backend.jwtSecret === 'local-dev-secret-change-me') {
    throw new Error('JWT_SECRET must be configured in production.');
  }

  return {
    ...config,
    backend: {
      ...config.backend,
      bodyLimit: getString('BODY_LIMIT', '1mb'),
      corsOrigin: getString('CORS_ORIGIN', nodeEnv === 'production' ? '' : '*'),
      redisEnabled: getBoolean('REDIS_ENABLED', true),
      aiEngineTimeout: getNumber('AI_ENGINE_TIMEOUT', 30000),
      aiEngineConnectTimeout: getNumber('AI_ENGINE_CONNECT_TIMEOUT', 5000),
      aiEngineEnabled: getBoolean('AI_ENGINE_ENABLED', true),
      aiEngineInternalToken: getString('AI_ENGINE_INTERNAL_TOKEN', ''),
      aiEngineAuthEnabled: getBoolean('AI_ENGINE_AUTH_ENABLED', true),
      llmDefaultProvider: getString('LLM_DEFAULT_PROVIDER', 'test'),
      llmDefaultModel: getString('LLM_DEFAULT_MODEL', 'test-model'),
      llmRequestTimeout: getNumber('LLM_REQUEST_TIMEOUT', 30000),
      llmConnectTimeout: getNumber('LLM_CONNECT_TIMEOUT', 5000),
      openaiApiKey: getString('OPENAI_API_KEY', ''),
      openaiDefaultModel: getString('OPENAI_MODEL', getString('OPENAI_DEFAULT_MODEL', '')),
      openaiRequestTimeout: getNumber('OPENAI_REQUEST_TIMEOUT', 30000),
      openaiMaxRetries: getBoundedNonNegativeInteger('OPENAI_MAX_RETRIES', 0, 3),
      anthropicApiKey: getString('ANTHROPIC_API_KEY', ''),
      anthropicDefaultModel: getString('ANTHROPIC_DEFAULT_MODEL', ''),
      anthropicDefaultMaxTokens: getNumber('ANTHROPIC_DEFAULT_MAX_TOKENS', 1024),
      anthropicRequestTimeout: getNumber('ANTHROPIC_REQUEST_TIMEOUT', 30000),
      anthropicMaxRetries: getBoundedNonNegativeInteger('ANTHROPIC_MAX_RETRIES', 0, 3),
      llmPrimaryProvider: getString('LLM_PRIMARY_PROVIDER', 'test'),
      llmFallbackProvider: getString('LLM_FALLBACK_PROVIDER', ''),
      llmFallbackEnabled: getBoolean('LLM_FALLBACK_ENABLED', false),
      llmMaxFallbackAttempts: getNumber('LLM_MAX_FALLBACK_ATTEMPTS', 1),
      llmRoutingConfig: getString('LLM_ROUTING_CONFIG', ''),
      taskUnderstandingLlmEnabled: getStrictBoolean('TASK_UNDERSTANDING_LLM_ENABLED', false),
      taskUnderstandingLlmTimeoutMs: getBoundedPositiveInteger('TASK_UNDERSTANDING_LLM_TIMEOUT_MS', 10000, 30000),
      taskUnderstandingLiveEvaluationEnabled: getStrictBoolean('TASK_UNDERSTANDING_LIVE_EVALUATION_ENABLED', false),
      promptRootDir: getString('PROMPT_ROOT_DIR', '../../prompts'),
      promptMaxDefinitionBytes: getNumber('PROMPT_MAX_DEFINITION_BYTES', 65536),
      promptMaxMessageBytes: getNumber('PROMPT_MAX_MESSAGE_BYTES', 16384),
      promptMaxVariables: getNumber('PROMPT_MAX_VARIABLES', 50),
      promptMaxRenderedBytes: getNumber('PROMPT_MAX_RENDERED_BYTES', 65536),
      conversationDefaultPageSize: getPositiveInteger('CONVERSATION_DEFAULT_PAGE_SIZE', 20),
      conversationMaxPageSize: getPositiveInteger('CONVERSATION_MAX_PAGE_SIZE', 100),
      conversationMaxMessageCharacters: getPositiveInteger('CONVERSATION_MAX_MESSAGE_CHARACTERS', 10000),
      conversationMaxAssistantCharacters: getPositiveInteger('CONVERSATION_MAX_ASSISTANT_CHARACTERS', 50000),
      conversationMaxHistoryMessages: getPositiveInteger('CONVERSATION_MAX_HISTORY_MESSAGES', 100),
      conversationMaxContextCharacters,
      conversationMaxMetadataBytes: getPositiveInteger('CONVERSATION_MAX_METADATA_BYTES', 8192),
      orchestratorTimeoutMs: getBoundedPositiveInteger('ORCHESTRATOR_TIMEOUT_MS', 60000, 120000),
      orchestratorMemoryMaxItems: getBoundedPositiveInteger('ORCHESTRATOR_MEMORY_MAX_ITEMS', 10, 50),
      orchestratorMemoryMaxCharacters: getBoundedPositiveInteger('ORCHESTRATOR_MEMORY_MAX_CHARACTERS', 12000, 50000),
      orchestratorContextMaxTokens: getBoundedPositiveInteger('ORCHESTRATOR_CONTEXT_MAX_TOKENS', 32768, 200000),
      orchestratorOutputMaxTokens: getBoundedPositiveInteger('ORCHESTRATOR_OUTPUT_MAX_TOKENS', 1024, 50000),
      orchestratorMemoryMaxTokens: getBoundedPositiveInteger('ORCHESTRATOR_MEMORY_MAX_TOKENS', 2048, 50000),
      orchestratorHistoryMaxTokens: getBoundedPositiveInteger('ORCHESTRATOR_HISTORY_MAX_TOKENS', 16384, 150000),
      developmentAuthEnabled: getBoolean('DEV_AUTH_ENABLED', false) && nodeEnv !== 'production',
      authorizationAuditRetentionDays: getBoundedPositiveInteger('AUTHORIZATION_AUDIT_RETENTION_DAYS', 365, 3650),
      shutdownTimeoutMs: getNumber('SHUTDOWN_TIMEOUT_MS', 10000),
      memoryMaxItems: getBoundedPositiveInteger('MEMORY_MAX_ITEMS', 50, 200),
      memoryMaxValueSize: getBoundedPositiveInteger('MEMORY_MAX_VALUE_SIZE', 10000, 100000),
      memoryMaxDescriptionSize: getBoundedPositiveInteger('MEMORY_MAX_DESCRIPTION_SIZE', 2000, 2000),
      memoryMaxMetadataSize: getBoundedPositiveInteger('MEMORY_MAX_METADATA_SIZE', 10000, 50000),
      knowledgeStorageRoot: getString('KNOWLEDGE_STORAGE_ROOT', './storage/knowledge'),
      knowledgeMaxProcessingBytes: config.backend.knowledgeMaxProcessingBytes,
      knowledgeMaxTextChars: config.backend.knowledgeMaxTextChars,
      knowledgeMaxChunks: config.backend.knowledgeMaxChunks,
      knowledgeMaxChunkChars: config.backend.knowledgeMaxChunkChars,
      knowledgeChunkOverlapChars: config.backend.knowledgeChunkOverlapChars,
      knowledgeMaxMetadataBytes: config.backend.knowledgeMaxMetadataBytes,
      knowledgeMaxJsonDepth: config.backend.knowledgeMaxJsonDepth,
      knowledgeMaxJsonArrayItems: config.backend.knowledgeMaxJsonArrayItems,
      knowledgeMaxCsvRows: config.backend.knowledgeMaxCsvRows,
      knowledgeMaxCsvColumns: config.backend.knowledgeMaxCsvColumns,
      knowledgeProcessingTimeoutMs: config.backend.knowledgeProcessingTimeoutMs,
      embeddingDefaultProvider: getString('EMBEDDING_DEFAULT_PROVIDER', 'test'),
      embeddingDefaultModel: getString('EMBEDDING_DEFAULT_MODEL', 'test-embedding-v1'),
      embeddingRequestTimeout: getBoundedPositiveInteger('EMBEDDING_REQUEST_TIMEOUT', 30000, 120000),
      embeddingConnectTimeout: getBoundedPositiveInteger('EMBEDDING_CONNECT_TIMEOUT', 5000, 30000),
      embeddingMaxBatchSize: getBoundedPositiveInteger('EMBEDDING_MAX_BATCH_SIZE', 32, 256),
      embeddingMaxInputLength: getBoundedPositiveInteger('EMBEDDING_MAX_INPUT_LENGTH', 10000, 100000),
      embeddingMaxRetries: getBoundedPositiveInteger('EMBEDDING_MAX_RETRIES', 1, 3),
      openaiEmbeddingApiKey: getString('OPENAI_EMBEDDING_API_KEY', ''),
      openaiEmbeddingDefaultModel: getString('OPENAI_EMBEDDING_DEFAULT_MODEL', 'text-embedding-3-small')
    }
  };
}

export const env = loadEnv();
