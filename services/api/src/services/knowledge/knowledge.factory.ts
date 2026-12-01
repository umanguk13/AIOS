import { getDatabaseModels } from '../../database/sequelize.js';
import type { ApiConfig } from '../../config/env.js';
import type { Logger } from '../../logging/logger.js';
import { LocalKnowledgeContentStore } from './knowledge-content.store.js';
import {
  KnowledgeChunkRepository,
  KnowledgeDocumentRepository,
  KnowledgeDocumentVersionRepository,
  KnowledgeSourceRepository
} from './knowledge.repository.js';
import { KnowledgeDocumentService } from './knowledge-document.service.js';
import { KnowledgeDocumentProcessorRegistry } from './processing/processor.registry.js';
import {
  CsvDocumentProcessor,
  JsonDocumentProcessor,
  MarkdownProcessor,
  PlainTextProcessor
} from './processing/text.processors.js';
import { KnowledgeDocumentProcessingService } from './knowledge-processing.service.js';

export function createConfiguredKnowledgeDocumentService(config: ApiConfig, logger: Logger): KnowledgeDocumentService {
  const models = getDatabaseModels();
  return new KnowledgeDocumentService(
    new KnowledgeSourceRepository(models),
    new KnowledgeDocumentRepository(models),
    new KnowledgeDocumentVersionRepository(models),
    new LocalKnowledgeContentStore(config.backend.knowledgeStorageRoot),
    {
      maxDocumentSizeBytes: config.backend.ragMaxDocumentSize,
      maxMetadataBytes: config.backend.memoryMaxMetadataSize
    },
    logger,
    new KnowledgeChunkRepository(models)
  );
}

export function createConfiguredKnowledgeProcessingService(config: ApiConfig, logger: Logger): KnowledgeDocumentProcessingService {
  const models = getDatabaseModels();
  const processors = new KnowledgeDocumentProcessorRegistry();
  processors.register(new PlainTextProcessor());
  processors.register(new MarkdownProcessor());
  processors.register(new JsonDocumentProcessor());
  processors.register(new CsvDocumentProcessor());
  return new KnowledgeDocumentProcessingService(
    new KnowledgeSourceRepository(models),
    new KnowledgeDocumentRepository(models),
    new KnowledgeDocumentVersionRepository(models),
    new KnowledgeChunkRepository(models),
    new LocalKnowledgeContentStore(config.backend.knowledgeStorageRoot),
    processors,
    {
      maxProcessingBytes: config.backend.knowledgeMaxProcessingBytes,
      maxTextChars: config.backend.knowledgeMaxTextChars,
      maxChunks: config.backend.knowledgeMaxChunks,
      maxChunkChars: config.backend.knowledgeMaxChunkChars,
      chunkOverlapChars: config.backend.knowledgeChunkOverlapChars,
      maxMetadataBytes: config.backend.knowledgeMaxMetadataBytes,
      maxJsonDepth: config.backend.knowledgeMaxJsonDepth,
      maxJsonArrayItems: config.backend.knowledgeMaxJsonArrayItems,
      maxCsvRows: config.backend.knowledgeMaxCsvRows,
      maxCsvColumns: config.backend.knowledgeMaxCsvColumns,
      timeoutMs: config.backend.knowledgeProcessingTimeoutMs
    },
    logger
  );
}
