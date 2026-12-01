import { createHash } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';
import type { Logger } from '../../logging/logger.js';
import type { AuthenticatedKnowledgeContext } from '../rag/contracts/knowledge.contracts.js';
import type { KnowledgeDocumentModel } from '../../database/models/knowledge-document.model.js';
import type { KnowledgeDocumentVersionModel } from '../../database/models/knowledge-document-version.model.js';
import type { KnowledgeSourceModel } from '../../database/models/knowledge-source.model.js';
import type {
  KnowledgeChunkRepositoryPort,
  KnowledgeDocumentRepositoryPort,
  KnowledgeDocumentVersionRepositoryPort,
  KnowledgeSourceRepositoryPort
} from './knowledge.repository.js';
import type { KnowledgeContentStore } from './knowledge-content.store.js';
import { DeterministicKnowledgeChunker } from './processing/deterministic.chunker.js';
import type { KnowledgeDocumentProcessorRegistry } from './processing/processor.registry.js';
import type { ProcessingLimits, PersistedChunkInput } from './processing/processing.types.js';

export interface KnowledgeProcessingResult {
  documentId: string;
  documentVersionId: string;
  status: 'PROCESSED';
  chunkCount: number;
  processedAt: string;
  idempotent: boolean;
}

export interface KnowledgeProcessingInput {
  documentId: string;
  documentVersionId: string;
}

interface ProcessingTarget {
  document: KnowledgeDocumentModel;
  version: KnowledgeDocumentVersionModel;
  source: KnowledgeSourceModel;
  idempotent: boolean;
  chunkCount: number;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class KnowledgeDocumentProcessingService {
  private readonly chunker = new DeterministicKnowledgeChunker();

  constructor(
    private readonly sources: KnowledgeSourceRepositoryPort,
    private readonly documents: KnowledgeDocumentRepositoryPort,
    private readonly versions: KnowledgeDocumentVersionRepositoryPort,
    private readonly chunks: KnowledgeChunkRepositoryPort,
    private readonly contentStore: KnowledgeContentStore,
    private readonly processors: KnowledgeDocumentProcessorRegistry,
    private readonly limits: ProcessingLimits,
    private readonly logger: Logger
  ) {}

  async process(
    ownerId: string,
    input: KnowledgeProcessingInput,
    context: AuthenticatedKnowledgeContext
  ): Promise<KnowledgeProcessingResult> {
    if (!uuidPattern.test(ownerId) || ownerId !== context.userId) {
      throw new AppError(401, 'KNOWLEDGE_UNAUTHORIZED', 'Authenticated user context is required.');
    }
    if (!input || !uuidPattern.test(input.documentId) || !uuidPattern.test(input.documentVersionId)) {
      throw new AppError(400, 'KNOWLEDGE_INVALID_INPUT', 'Document processing identifiers are invalid.');
    }

    const startedAt = Date.now();
    const executionId = context.executionId || context.requestId;
    let target: ProcessingTarget;
    try {
      target = await this.beginProcessing(ownerId, input);
    } catch (error) {
      this.logFailure(context, executionId, input, error);
      throw error;
    }

    if (target.idempotent) {
      return {
        documentId: target.document.id,
        documentVersionId: target.version.id,
        status: 'PROCESSED',
        chunkCount: target.chunkCount,
        processedAt: target.document.processedAt?.toISOString() ?? target.document.updatedAt.toISOString(),
        idempotent: true
      };
    }

    const source = target.source;

    const telemetry = {
      requestId: context.requestId,
      executionId,
      documentId: target.document.id,
      documentVersionId: target.version.id,
      contentType: target.version.contentType,
      contentSize: target.version.contentSizeBytes
    };
    this.logger.info('knowledge.processing.started', telemetry);
    try {
      if (target.version.contentSizeBytes > this.limits.maxProcessingBytes) {
        throw new AppError(413, 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Document exceeds the processing byte limit.');
      }
      const content = await this.contentStore.get(target.version.storageReference);
      const actualHash = createHash('sha256').update(content).digest('hex');
      if (actualHash !== target.version.contentHash || actualHash !== target.document.contentHash) {
        throw new AppError(422, 'KNOWLEDGE_PROCESSING_INTEGRITY_FAILED', 'Stored document integrity verification failed.');
      }
      const processor = this.processors.resolve(target.version.contentType);
      const processingLimits = {
        ...this.limits,
        deadlineAt: Date.now() + this.limits.timeoutMs
      };
      const normalized = await runWithTimeout(
        processor.process({
          documentId: target.document.id,
          documentVersionId: target.version.id,
          ownerId,
          scope: target.document.scope,
          title: target.document.title,
          contentType: target.version.contentType,
          contentHash: target.version.contentHash,
          content,
          limits: processingLimits
        }),
        this.limits.timeoutMs
      );
      const normalizedDocument = {
        ...normalized,
        ownerId,
        scope: target.document.scope
      };
      const candidates = this.chunker.chunk(normalizedDocument, processingLimits);
      const persistedChunks = candidates.map((candidate): PersistedChunkInput => {
        validateCandidate(candidate, this.limits);
        const metadata = {
          ...candidate.metadata,
          sourceId: source.id,
          documentId: target.document.id,
          documentVersionId: target.version.id,
          documentVersion: target.version.version,
          chunkSequence: candidate.sequence,
          contentHash: candidate.contentHash,
          contentType: target.version.contentType
        };
        if (Buffer.byteLength(JSON.stringify(metadata), 'utf8') > this.limits.maxMetadataBytes) {
          throw new AppError(413, 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Chunk metadata exceeds the configured limit.');
        }
        const logicalId = createHash('sha256')
          .update(`${target.version.id}:${candidate.sequence}:${candidate.contentHash}`, 'utf8')
          .digest('hex');
        return {
          ...candidate,
          id: deterministicUuid(logicalId),
          logicalId,
          documentId: target.document.id,
          documentVersionId: target.version.id,
          ownerId,
          scope: target.document.scope,
          contentType: target.version.contentType,
          metadata
        };
      });

      const processedAt = new Date();
      try {
        await this.documents.withTransaction(async (transaction) => {
          const currentDocument = await this.documents.findOwned(target.document.id, ownerId, transaction, true);
          const currentVersion = await this.versions.findOwnedVersion(
            target.document.id,
            target.version.id,
            ownerId,
            transaction,
            true
          );
          if (!currentDocument || !currentVersion
            || currentDocument.status !== 'PROCESSING'
            || currentDocument.currentVersion !== currentVersion.version
            || currentVersion.status !== 'READY') {
            throw new AppError(409, 'KNOWLEDGE_PROCESSING_CONFLICT', 'Document version changed during processing.');
          }
          await this.chunks.replaceForVersion(target.version.id, ownerId, persistedChunks, transaction);
          await this.documents.update(currentDocument, { status: 'PROCESSED', processedAt }, transaction);
        });
      } catch (error) {
        if (error instanceof AppError && error.code === 'KNOWLEDGE_PROCESSING_CONFLICT') throw error;
        throw new AppError(500, 'KNOWLEDGE_CHUNK_PERSISTENCE_FAILED', 'Knowledge chunks could not be persisted.');
      }

      this.logger.info('knowledge.chunking.completed', { ...telemetry, chunkCount: persistedChunks.length });
      this.logger.info('knowledge.processing.completed', {
        ...telemetry,
        chunkCount: persistedChunks.length,
        durationMs: Date.now() - startedAt,
        status: 'PROCESSED'
      });
      return {
        documentId: target.document.id,
        documentVersionId: target.version.id,
        status: 'PROCESSED',
        chunkCount: persistedChunks.length,
        processedAt: processedAt.toISOString(),
        idempotent: false
      };
    } catch (error) {
      await this.markProcessingFailed(target.document.id, ownerId);
      const normalized = normalizeProcessingError(error);
      this.logFailure(context, executionId, input, normalized, target.version.contentType, target.version.contentSizeBytes);
      throw normalized;
    }
  }

  private async beginProcessing(ownerId: string, input: KnowledgeProcessingInput): Promise<ProcessingTarget> {
    return this.documents.withTransaction(async (transaction) => {
      const document = await this.documents.findOwned(input.documentId, ownerId, transaction, true);
      const version = await this.versions.findOwnedVersion(
        input.documentId,
        input.documentVersionId,
        ownerId,
        transaction,
        true
      );
      if (!document || !version) {
        throw new AppError(404, 'KNOWLEDGE_DOCUMENT_NOT_FOUND', 'Knowledge document was not found.');
      }
      const source = await this.sources.findActiveOwned(document.sourceId, ownerId);
      if (!source
        || source.scope !== document.scope
        || (source.scope === 'PROJECT' && (!source.projectId || !await this.sources.projectOwnedBy(source.projectId, ownerId)))
        || (source.scope === 'CONVERSATION' && (!source.conversationId || !await this.sources.conversationOwnedBy(source.conversationId, ownerId)))) {
        throw new AppError(404, 'KNOWLEDGE_DOCUMENT_NOT_FOUND', 'Knowledge document was not found.');
      }
      if (version.status !== 'READY' || version.version !== document.currentVersion) {
        throw new AppError(409, 'KNOWLEDGE_PROCESSING_NOT_READY', 'Only the current READY document version can be processed.');
      }
      if (document.status === 'PROCESSED') {
        const chunkCount = await this.chunks.countForVersion(version.id, ownerId, transaction);
        if (chunkCount === 0) {
          throw new AppError(409, 'KNOWLEDGE_PROCESSING_CONFLICT', 'Processed document has no persisted chunks.');
        }
        return { document, version, source, idempotent: true, chunkCount };
      }
      if (document.status === 'PROCESSING') {
        throw new AppError(409, 'KNOWLEDGE_PROCESSING_CONFLICT', 'Document version is already processing.');
      }
      if (document.status !== 'READY' && document.status !== 'FAILED') {
        throw new AppError(409, 'KNOWLEDGE_PROCESSING_NOT_READY', 'Document version is not ready for processing.');
      }
      await this.documents.update(document, { status: 'PROCESSING', processedAt: null }, transaction);
      return { document, version, source, idempotent: false, chunkCount: 0 };
    });
  }

  private async markProcessingFailed(documentId: string, ownerId: string): Promise<void> {
    await this.documents.withTransaction(async (transaction) => {
      const document = await this.documents.findOwned(documentId, ownerId, transaction, true);
      if (document?.status === 'PROCESSING') {
        await this.documents.update(document, { status: 'FAILED', processedAt: null }, transaction);
      }
    });
  }

  private logFailure(
    context: AuthenticatedKnowledgeContext,
    executionId: string,
    input: KnowledgeProcessingInput,
    error: unknown,
    contentType?: string,
    contentSize?: number
  ): void {
    const code = error instanceof AppError ? error.code : 'KNOWLEDGE_PROCESSING_FAILED';
    this.logger.error('knowledge.processing.failed', {
      requestId: context.requestId,
      executionId,
      documentId: input.documentId,
      documentVersionId: input.documentVersionId,
      ...(contentType ? { contentType } : {}),
      ...(contentSize === undefined ? {} : { contentSize }),
      status: 'FAILED',
      errorCode: code
    });
    if (code === 'KNOWLEDGE_PROCESSING_INTEGRITY_FAILED') {
      this.logger.error('knowledge.processing.integrity_failed', {
        requestId: context.requestId,
        executionId,
        documentId: input.documentId,
        documentVersionId: input.documentVersionId,
        errorCode: code
      });
    } else if (code === 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED') {
      this.logger.warn('knowledge.processing.limit_exceeded', {
        requestId: context.requestId,
        executionId,
        documentId: input.documentId,
        documentVersionId: input.documentVersionId,
        errorCode: code
      });
    }
  }
}

function validateCandidate(
  candidate: { sequence: number; content: string; contentHash: string; charCount: number; tokenEstimate: number; metadata: Record<string, unknown> },
  limits: ProcessingLimits
): void {
  const hash = createHash('sha256').update(candidate.content, 'utf8').digest('hex');
  if (!Number.isSafeInteger(candidate.sequence) || candidate.sequence < 1
    || candidate.content.length < 1 || candidate.content.length > limits.maxChunkChars
    || candidate.charCount !== candidate.content.length
    || candidate.contentHash !== hash
    || !Number.isSafeInteger(candidate.tokenEstimate) || candidate.tokenEstimate < 0
    || candidate.tokenEstimate > limits.maxChunkChars) {
    throw new AppError(500, 'KNOWLEDGE_CHUNKING_FAILED', 'Generated chunk failed validation.');
  }
}

function normalizeProcessingError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  return new AppError(500, 'KNOWLEDGE_PROCESSING_FAILED', 'Document processing failed.');
}

function deterministicUuid(logicalId: string): string {
  const bytes = Buffer.from(logicalId.slice(0, 32), 'hex');
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const value = bytes.toString('hex');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

async function runWithTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new AppError(408, 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Document processing exceeded its time limit.')), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
