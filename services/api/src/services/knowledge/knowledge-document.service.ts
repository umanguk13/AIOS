import { randomUUID, createHash } from 'node:crypto';
import { TextDecoder } from 'node:util';
import { UniqueConstraintError } from 'sequelize';
import { AppError } from '../../errors/app-error.js';
import type { Logger } from '../../logging/logger.js';
import type {
  AuthenticatedKnowledgeContext,
  KnowledgeJsonValue,
  KnowledgeMetadata,
  KnowledgeScope,
  KnowledgeSource
} from '../rag/contracts/knowledge.contracts.js';
import type { KnowledgeSourceModel } from '../../database/models/knowledge-source.model.js';
import type { KnowledgeDocumentModel } from '../../database/models/knowledge-document.model.js';
import type { KnowledgeDocumentVersionModel } from '../../database/models/knowledge-document-version.model.js';
import type {
  KnowledgeDocumentRepositoryPort,
  KnowledgeDocumentVersionRepositoryPort,
  KnowledgeChunkRepositoryPort,
  KnowledgeSourceRepositoryPort
} from './knowledge.repository.js';
import type { KnowledgeContentStore } from './knowledge-content.store.js';
import { allowOnlyFields, idPage, parseIdPage } from '../../validation/basic.validation.js';

export interface KnowledgeIngestionLimits {
  maxDocumentSizeBytes: number;
  maxMetadataBytes: number;
}

export interface CreateKnowledgeSourceInput {
  scope: KnowledgeScope;
  projectId?: string;
  conversationId?: string;
  name: string;
  description?: string | null;
  metadata?: KnowledgeMetadata;
}

export interface IngestKnowledgeDocumentInput {
  sourceId: string;
  documentId?: string;
  filename: string;
  contentType: string;
  content: Buffer;
}

export interface KnowledgeDocumentResult {
  id: string;
  documentVersionId: string;
  sourceId: string;
  version: number;
  status: KnowledgeDocumentModel['status'];
  contentType: string;
  contentSizeBytes: number;
  contentHash: string;
  createdAt: string;
  idempotent: boolean;
}

export interface KnowledgeDocumentDetail {
  id: string;
  sourceId: string;
  title: string;
  contentType: string;
  status: KnowledgeDocumentModel['status'];
  currentVersion: number;
  documentVersionId: string;
  updatedAt: string;
  contentSizeBytes: number;
  uploadedAt: string;
  processedAt: string | null;
  chunkCount: number;
  extractedPreview: string | null;
  previewTruncated: boolean;
}

interface SourceMetadataUpdate {
  name?: string;
  description?: string | null;
  metadata?: KnowledgeMetadata;
}

interface PreparedIngestion {
  document: KnowledgeDocumentModel;
  version: KnowledgeDocumentVersionModel;
  duplicate: boolean;
  createdDocument: boolean;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const extensionTypes: Readonly<Record<string, string>> = {
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.csv': 'text/csv'
};
const secretKeyPattern = /password|api[_-]?key|token|secret|authorization|cookie/i;

export class KnowledgeDocumentService {
  constructor(
    private readonly sources: KnowledgeSourceRepositoryPort,
    private readonly documents: KnowledgeDocumentRepositoryPort,
    private readonly versions: KnowledgeDocumentVersionRepositoryPort,
    private readonly contentStore: KnowledgeContentStore,
    private readonly limits: KnowledgeIngestionLimits,
    private readonly logger: Logger,
    private readonly chunks?: KnowledgeChunkRepositoryPort
  ) {}

  async listSources(ownerId: string, query: Record<string, unknown>, context: AuthenticatedKnowledgeContext) {
    this.assertAuthenticated(ownerId, context);
    allowOnlyFields(query, ['limit', 'cursor']);
    const { limit, cursor } = parseIdPage(query);
    const rows = await this.sources.listOwned(ownerId, limit + 1, cursor);
    return idPage(rows.map(({ id, name, description, scope, status }) => ({ id, name, description, scope, status })), limit);
  }

  async listDocuments(ownerId: string, query: Record<string, unknown>, context: AuthenticatedKnowledgeContext) {
    this.assertAuthenticated(ownerId, context);
    allowOnlyFields(query, ['limit', 'cursor', 'sourceId', 'title', 'status', 'contentType']);
    const { limit, cursor } = parseIdPage(query);
    const sourceId = optionalUuid(query.sourceId);
    if (!sourceId) throw invalidInput();
    const source = await this.sources.findActiveOwned(sourceId, ownerId);
    if (!source || source.scope === 'SYSTEM' || source.sourceType !== 'UPLOAD'
      || !await this.sourceScopeOwned(source, ownerId)) throw sourceNotFound();
    const title = optionalSearchText(query.title, 200);
    const status = optionalDocumentStatus(query.status);
    const contentType = optionalContentType(query.contentType);
    const page = idPage(await this.documents.listOwned(ownerId, sourceId, limit + 1, cursor, {
      ...(title ? { title } : {}),
      ...(status ? { status } : {}),
      ...(contentType ? { contentType } : {})
    }), limit);
    const versions = page.items.length ? await this.versions.listReady(ownerId,
      page.items.map(doc => ({ documentId: doc.id, version: doc.currentVersion }))) : [];
    const versionIds = new Map(versions.map(v => [`${v.documentId}:${v.version}`, v.id]));
    return { nextCursor: page.nextCursor, items: page.items.map(({ id, title, status, currentVersion, contentType, updatedAt }) => ({
      id, sourceId, title, status, currentVersion, documentVersionId: versionIds.get(`${id}:${currentVersion}`) ?? null,
      contentType, updatedAt: updatedAt.toISOString()
    })) };
  }

  async getDocumentDetail(
    ownerId: string,
    documentId: string,
    context: AuthenticatedKnowledgeContext
  ): Promise<KnowledgeDocumentDetail> {
    this.assertAuthenticated(ownerId, context);
    if (!uuidPattern.test(documentId)) throw invalidInput();
    const document = await this.documents.findOwnedDocument(documentId, ownerId);
    if (!document || document.status === 'ARCHIVED' || document.status === 'DELETED') throw documentNotFound();
    const source = await this.sources.findActiveOwned(document.sourceId, ownerId);
    if (!source || source.scope !== document.scope || !await this.sourceScopeOwned(source, ownerId)) throw documentNotFound();
    const version = await this.versions.getOwned(document.id, document.currentVersion, ownerId);
    if (!version) throw documentNotFound();
    if (!this.chunks) {
      throw new AppError(500, 'RAG_CONFIGURATION_ERROR', 'Document inspection is not configured.');
    }

    const preview = document.status === 'PROCESSED'
      ? await this.chunks.readPreviewForVersion(version.id, ownerId, 5)
      : { count: 0, chunks: [] };
    const joinedPreview = preview.chunks.map(chunk => chunk.content).join('\n\n');
    const extractedPreview = Array.from(joinedPreview).slice(0, 4000).join('');
    return {
      id: document.id,
      sourceId: document.sourceId,
      title: document.title,
      contentType: version.contentType,
      status: document.status,
      currentVersion: version.version,
      documentVersionId: version.id,
      updatedAt: document.updatedAt.toISOString(),
      contentSizeBytes: version.contentSizeBytes,
      uploadedAt: version.createdAt.toISOString(),
      processedAt: document.processedAt?.toISOString() ?? null,
      chunkCount: preview.count,
      extractedPreview: extractedPreview || null,
      previewTruncated: joinedPreview.length > extractedPreview.length || preview.count > preview.chunks.length
    };
  }

  async updateSource(
    ownerId: string,
    sourceId: string,
    input: unknown,
    context: AuthenticatedKnowledgeContext
  ): Promise<KnowledgeSource> {
    this.assertAuthenticated(ownerId, context);
    if (!uuidPattern.test(sourceId)) throw invalidInput();
    const values = parseSourceMetadataUpdate(input, this.limits.maxMetadataBytes);
    const source = await this.sources.findActiveOwned(sourceId, ownerId);
    if (!source || !await this.sourceScopeOwned(source, ownerId)) throw sourceNotFound();
    await this.sources.update(source, values);
    return toKnowledgeSource(source);
  }

  async archiveSource(
    ownerId: string,
    sourceId: string,
    context: AuthenticatedKnowledgeContext
  ): Promise<KnowledgeSource> {
    this.assertAuthenticated(ownerId, context);
    if (!uuidPattern.test(sourceId)) throw invalidInput();
    const source = await this.sources.findActiveOwned(sourceId, ownerId);
    if (!source || !await this.sourceScopeOwned(source, ownerId)) throw sourceNotFound();
    await this.sources.update(source, { status: 'ARCHIVED' });
    return toKnowledgeSource(source);
  }

  async createSource(
    ownerId: string,
    input: unknown,
    context: AuthenticatedKnowledgeContext
  ): Promise<KnowledgeSource> {
    this.assertAuthenticated(ownerId, context);
    const parsed = parseSourceInput(input, this.limits.maxMetadataBytes);
    if (parsed.scope === 'SYSTEM') throw forbidden();
    if (parsed.scope === 'PROJECT' && !await this.sources.projectOwnedBy(parsed.projectId!, ownerId)) throw sourceNotFound();
    if (parsed.scope === 'CONVERSATION' && !await this.sources.conversationOwnedBy(parsed.conversationId!, ownerId)) throw sourceNotFound();

    const source = await this.sources.create({
      ownerId,
      projectId: parsed.projectId ?? null,
      conversationId: parsed.conversationId ?? null,
      scope: parsed.scope,
      name: parsed.name,
      description: parsed.description ?? null,
      sourceType: 'UPLOAD',
      metadata: parsed.metadata ?? {}
    });
    return toKnowledgeSource(source);
  }

  async ingest(
    ownerId: string,
    input: IngestKnowledgeDocumentInput,
    context: AuthenticatedKnowledgeContext
  ): Promise<KnowledgeDocumentResult> {
    this.assertAuthenticated(ownerId, context);
    const executionId = randomUUID();
    const startedAt = Date.now();
    let validated: IngestKnowledgeDocumentInput;
    try {
      validated = validateIngestionInput(input, this.limits.maxDocumentSizeBytes);
    } catch (error) {
      this.logger.error('knowledge.ingestion.failed', {
        requestId: context.requestId,
        executionId,
        stage: 'validation',
        status: 'FAILED',
        errorCode: knowledgeErrorCode(error, 'KNOWLEDGE_INVALID_INPUT')
      });
      throw error;
    }
    const source = await this.sources.findActiveOwned(validated.sourceId, ownerId);
    if (!source) {
      this.logger.error('knowledge.ingestion.failed', {
        requestId: context.requestId,
        executionId,
        sourceId: validated.sourceId,
        stage: 'authorization',
        status: 'FAILED',
        errorCode: 'KNOWLEDGE_SOURCE_NOT_FOUND'
      });
      throw sourceNotFound();
    }
    const telemetry = {
      requestId: context.requestId,
      executionId,
      sourceId: source.id,
      scope: source.scope,
      contentType: validated.contentType,
      contentSize: validated.content.length
    };
    this.logger.info('knowledge.ingestion.started', telemetry);

    const contentHash = createHash('sha256').update(validated.content).digest('hex');
    this.logger.debug('knowledge.ingestion.progress', { ...telemetry, stage: 'hashing' });
    let prepared: PreparedIngestion;
    try {
      prepared = await this.prepareVersion(ownerId, source, validated, contentHash);
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new AppError(409, 'KNOWLEDGE_VERSION_CONFLICT', 'A document version was created concurrently; retry the request.');
      }
      throw error;
    }

    if (prepared.duplicate) {
      this.logger.info('knowledge.document.duplicate', {
        ...telemetry,
        documentId: prepared.document.id,
        status: prepared.version.status,
        durationMs: Date.now() - startedAt
      });
      if (prepared.version.status === 'FAILED') {
        throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'The prior ingestion attempt for this content failed.');
      }
      return toDocumentResult(prepared.document, prepared.version, prepared.version.status, true);
    }
    if (prepared.createdDocument) {
      this.logger.info('knowledge.document.created', {
        ...telemetry,
        documentId: prepared.document.id,
        stage: 'persistence',
        status: 'PENDING'
      });
    }

    try {
      this.logger.debug('knowledge.ingestion.progress', { ...telemetry, documentId: prepared.document.id, stage: 'storage' });
      await this.contentStore.put(prepared.version.storageReference, validated.content);
      const storedContent = await this.contentStore.get(prepared.version.storageReference);
      const storedHash = createHash('sha256').update(storedContent).digest('hex');
      if (storedHash !== contentHash) {
        throw new AppError(500, 'KNOWLEDGE_INTEGRITY_FAILED', 'Stored document integrity verification failed.');
      }
      this.logger.debug('knowledge.ingestion.progress', { ...telemetry, documentId: prepared.document.id, stage: 'integrity' });
    } catch (error) {
      await this.contentStore.delete(prepared.version.storageReference).catch(() => {
        this.logger.error('knowledge.ingestion.failed', {
          ...telemetry,
          documentId: prepared.document.id,
          status: 'FAILED',
          errorCode: 'KNOWLEDGE_STORAGE_FAILED'
        });
      });
      await this.failVersion(prepared, telemetry, error instanceof AppError && error.code === 'KNOWLEDGE_INTEGRITY_FAILED' ? 'KNOWLEDGE_INTEGRITY_FAILED' : 'KNOWLEDGE_STORAGE_FAILED');
      if (error instanceof AppError && error.code === 'KNOWLEDGE_INTEGRITY_FAILED') throw error;
      this.logger.error('knowledge.document.storage_failed', { ...telemetry, documentId: prepared.document.id, errorCode: 'KNOWLEDGE_STORAGE_FAILED' });
      throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'Document content storage failed.');
    }

    try {
      await this.documents.withTransaction(async (transaction) => {
        const document = await this.documents.findOwned(prepared.document.id, ownerId, transaction, true);
        const version = await this.versions.findForDocumentHash(prepared.document.id, contentHash, transaction, true);
        if (!document || !version || version.id !== prepared.version.id) {
          throw new AppError(409, 'KNOWLEDGE_VERSION_CONFLICT', 'The document version changed during ingestion.');
        }
        await this.versions.update(version, { status: 'READY' }, transaction);
        if (document.currentVersion === version.version && document.contentHash === contentHash) {
          await this.documents.update(document, { status: 'READY' }, transaction);
        }
      });
    } catch (error) {
      await this.contentStore.delete(prepared.version.storageReference).catch(() => {
        this.logger.error('knowledge.ingestion.failed', {
          ...telemetry,
          documentId: prepared.document.id,
          status: 'FAILED',
          errorCode: 'KNOWLEDGE_STORAGE_FAILED'
        });
      });
      await this.failVersion(prepared, telemetry, 'KNOWLEDGE_STORAGE_FAILED');
      if (error instanceof AppError && error.code === 'KNOWLEDGE_VERSION_CONFLICT') throw error;
      throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'Document ingestion could not be finalized.');
    }

    const completed = await this.versions.getOwned(prepared.document.id, prepared.version.version, ownerId);
    if (!completed) throw new AppError(500, 'KNOWLEDGE_VERSION_CONFLICT', 'Ingested document version is unavailable.');
    const result = toDocumentResult(prepared.document, completed, 'READY');
    this.logger.info('knowledge.ingestion.completed', {
      ...telemetry,
      documentId: prepared.document.id,
      status: result.status,
      durationMs: Date.now() - startedAt
    });
    return result;
  }

  private async prepareVersion(
    ownerId: string,
    source: KnowledgeSourceModel,
    input: IngestKnowledgeDocumentInput,
    contentHash: string
  ): Promise<PreparedIngestion> {
    return this.documents.withTransaction(async (transaction) => {
      let document: KnowledgeDocumentModel;
      let createdDocument = false;
      if (input.documentId) {
        const found = await this.documents.findOwned(input.documentId, ownerId, transaction, true);
        if (!found || found.sourceId !== source.id) throw documentNotFound();
        if (found.status === 'ARCHIVED' || found.status === 'DELETED') {
          throw new AppError(409, 'KNOWLEDGE_VERSION_CONFLICT', 'Archived documents cannot receive new versions.');
        }
        document = found;
      } else {
        document = await this.documents.create({
          sourceId: source.id,
          ownerId,
          scope: source.scope,
          title: titleFromFilename(input.filename),
          contentType: input.contentType,
          status: 'PENDING',
          currentVersion: 1,
          contentHash,
          metadata: { originalFilename: input.filename }
        }, transaction);
        createdDocument = true;
      }

      const existing = await this.versions.findForDocumentHash(document.id, contentHash, transaction, true);
      if (existing) return { document, version: existing, duplicate: true, createdDocument: false };

      const nextVersion = input.documentId ? document.currentVersion + 1 : 1;
      const version = await this.versions.create({
        documentId: document.id,
        ownerId,
        version: nextVersion,
        contentHash,
        contentSizeBytes: input.content.length,
        contentType: input.contentType,
        storageReference: randomUUID(),
        status: 'PENDING',
        metadata: { originalFilename: input.filename }
      }, transaction);
      await this.documents.update(document, {
        contentType: input.contentType,
        status: 'PENDING',
        currentVersion: nextVersion,
        contentHash,
        ...(nextVersion === 1 ? {} : { metadata: { ...document.metadata, originalFilename: input.filename } })
      }, transaction);
      return { document, version, duplicate: false, createdDocument };
    });
  }

  private async failVersion(
    prepared: PreparedIngestion,
    telemetry: Record<string, unknown>,
    errorCode: 'KNOWLEDGE_STORAGE_FAILED' | 'KNOWLEDGE_INTEGRITY_FAILED'
  ): Promise<void> {
    await this.documents.withTransaction(async (transaction) => {
      const document = await this.documents.findOwned(prepared.document.id, prepared.document.ownerId, transaction, true);
      const version = await this.versions.findForDocumentHash(prepared.document.id, prepared.version.contentHash, transaction, true);
      if (version && version.status === 'PENDING') await this.versions.update(version, { status: 'FAILED' }, transaction);
      if (document?.currentVersion === prepared.version.version) {
        await this.documents.update(document, { status: 'FAILED' }, transaction);
      }
    });
    this.logger.error('knowledge.ingestion.failed', {
      ...telemetry,
      documentId: prepared.document.id,
      status: 'FAILED',
      errorCode
    });
  }

  private assertAuthenticated(ownerId: string, context: AuthenticatedKnowledgeContext): void {
    if (!uuidPattern.test(ownerId) || ownerId !== context.userId) {
      throw new AppError(401, 'KNOWLEDGE_UNAUTHORIZED', 'Authenticated user context is required.');
    }
  }

  private async sourceScopeOwned(source: KnowledgeSourceModel, ownerId: string): Promise<boolean> {
    if (source.scope === 'USER') return true;
    if (source.scope === 'PROJECT') {
      if (!source.projectId) return false;
      return this.sources.projectOwnedBy(source.projectId, ownerId);
    }
    if (source.scope === 'CONVERSATION') {
      if (!source.conversationId) return false;
      return this.sources.conversationOwnedBy(source.conversationId, ownerId);
    }
    return false;
  }
}

function parseSourceInput(value: unknown, maxMetadataBytes: number): CreateKnowledgeSourceInput & {
  name: string;
  scope: KnowledgeScope;
  metadata?: KnowledgeMetadata;
} {
  if (!isRecord(value)) throw invalidInput();
  rejectUnknownFields(value, ['scope', 'projectId', 'conversationId', 'name', 'description', 'metadata']);
  if (value.scope !== 'USER' && value.scope !== 'PROJECT' && value.scope !== 'CONVERSATION' && value.scope !== 'SYSTEM') throw invalidInput();
  if (typeof value.name !== 'string' || value.name.trim().length < 1 || value.name.trim().length > 200) throw invalidInput();
  if (value.description !== undefined && value.description !== null
    && (typeof value.description !== 'string' || value.description.length > 2000)) throw invalidInput();
  const projectId = optionalUuid(value.projectId);
  const conversationId = optionalUuid(value.conversationId);
  const scopeValid = value.scope === 'SYSTEM'
    ? projectId === undefined && conversationId === undefined
    : value.scope === 'USER'
    ? projectId === undefined && conversationId === undefined
    : value.scope === 'PROJECT'
      ? projectId !== undefined && conversationId === undefined
      : value.scope === 'CONVERSATION' && projectId === undefined && conversationId !== undefined;
  if (!scopeValid) throw invalidInput();
  let metadata: KnowledgeMetadata | undefined;
  if (value.metadata !== undefined) {
    if (!isRecord(value.metadata) || Buffer.byteLength(JSON.stringify(value.metadata), 'utf8') > maxMetadataBytes) throw invalidInput();
    metadata = normalizeSafeMetadata(value.metadata);
  }
  return {
    scope: value.scope,
    name: value.name.trim(),
    ...(projectId === undefined ? {} : { projectId }),
    ...(conversationId === undefined ? {} : { conversationId }),
    ...(value.description === undefined ? {} : { description: value.description as string | null }),
    ...(metadata === undefined ? {} : { metadata })
  };
}

function parseSourceMetadataUpdate(value: unknown, maxMetadataBytes: number): SourceMetadataUpdate {
  if (!isRecord(value)) throw invalidInput();
  rejectUnknownFields(value, ['name', 'description', 'metadata']);
  if (!Object.keys(value).length) throw invalidInput();
  const update: SourceMetadataUpdate = {};
  if (value.name !== undefined) {
    if (typeof value.name !== 'string' || value.name.trim().length < 1 || value.name.trim().length > 200) throw invalidInput();
    update.name = value.name.trim();
  }
  if (value.description !== undefined) {
    if (value.description !== null && (typeof value.description !== 'string' || value.description.length > 2000)) throw invalidInput();
    update.description = value.description as string | null;
  }
  if (value.metadata !== undefined) {
    if (!isRecord(value.metadata) || Buffer.byteLength(JSON.stringify(value.metadata), 'utf8') > maxMetadataBytes) throw invalidInput();
    update.metadata = normalizeSafeMetadata(value.metadata);
  }
  return update;
}

function optionalSearchText(value: unknown, maximum: number): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > maximum) throw invalidInput();
  return value.trim() || undefined;
}

function optionalDocumentStatus(value: unknown): 'PENDING' | 'PROCESSING' | 'READY' | 'PROCESSED' | 'FAILED' | undefined {
  if (value === undefined || value === '') return undefined;
  if (value === 'PENDING' || value === 'PROCESSING' || value === 'READY' || value === 'PROCESSED' || value === 'FAILED') {
    return value;
  }
  throw invalidInput();
}

function optionalContentType(value: unknown): string | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || !Object.values(extensionTypes).includes(value)) throw invalidInput();
  return value;
}

function validateIngestionInput(input: IngestKnowledgeDocumentInput, maxBytes: number): IngestKnowledgeDocumentInput {
  if (!input || !uuidPattern.test(input.sourceId)) throw invalidInput();
  if (input.documentId !== undefined && !uuidPattern.test(input.documentId)) throw invalidInput();
  if (!Buffer.isBuffer(input.content) || input.content.length === 0) throw invalidInput();
  if (input.content.length > maxBytes) {
    throw new AppError(413, 'KNOWLEDGE_DOCUMENT_TOO_LARGE', 'Document exceeds the configured size limit.');
  }
  const filename = validateFilename(input.filename);
  const contentType = input.contentType.trim().toLowerCase().split(';', 1)[0] ?? '';
  if (!Object.values(extensionTypes).includes(contentType)) {
    throw new AppError(415, 'KNOWLEDGE_UNSUPPORTED_TYPE', 'Document content type is not supported.');
  }
  if (extensionTypes[pathExtension(filename)] !== contentType) {
    throw invalidInput();
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(input.content);
  } catch {
    throw invalidInput();
  }
  if (text.trim().length === 0 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) throw invalidInput();
  if (contentType === 'application/json') {
    try {
      JSON.parse(text);
    } catch {
      throw invalidInput();
    }
  }
  return { ...input, filename, contentType };
}

function validateFilename(value: string): string {
  if (typeof value !== 'string') throw invalidInput();
  const filename = value.normalize('NFC').trim();
  if (filename.length < 1 || filename.length > 255 || /[\/\\:\u0000-\u001f\u007f]/.test(filename)
    || filename === '.' || filename === '..' || filename.startsWith('.')) {
    throw invalidInput();
  }
  return filename;
}

function pathExtension(filename: string): string {
  const index = filename.lastIndexOf('.');
  return index < 0 ? '' : filename.slice(index).toLowerCase();
}

function titleFromFilename(filename: string): string {
  const extension = pathExtension(filename);
  return filename.slice(0, filename.length - extension.length).slice(0, 500) || filename.slice(0, 500);
}

function normalizeSafeMetadata(value: unknown, depth = 0): KnowledgeMetadata {
  if (!isRecord(value) || depth > 8 || Object.keys(value).length > 1000) throw invalidInput();
  const normalized: KnowledgeMetadata = {};
  for (const [key, item] of Object.entries(value)) {
    if (secretKeyPattern.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key)) throw invalidInput();
    normalized[key] = normalizeSafeValue(item, depth + 1);
  }
  return normalized;
}

function normalizeSafeValue(value: unknown, depth: number): KnowledgeJsonValue {
  if (depth > 8) throw invalidInput();
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw invalidInput();
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 1000) throw invalidInput();
    return value.map((item) => normalizeSafeValue(item, depth + 1));
  }
  if (!isRecord(value) || Object.keys(value).length > 1000) throw invalidInput();
  const normalized: KnowledgeMetadata = {};
  for (const [key, item] of Object.entries(value)) {
    if (secretKeyPattern.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key)) throw invalidInput();
    normalized[key] = normalizeSafeValue(item, depth + 1);
  }
  return normalized;
}

function toKnowledgeSource(source: KnowledgeSourceModel): KnowledgeSource {
  return {
    id: source.id,
    ownerId: source.ownerId,
    scope: source.scope,
    name: source.name,
    description: source.description,
    sourceType: source.sourceType,
    status: source.status,
    metadata: source.metadata,
    createdAt: source.createdAt.toISOString(),
    updatedAt: source.updatedAt.toISOString()
  };
}

function toDocumentResult(
  document: KnowledgeDocumentModel,
  version: KnowledgeDocumentVersionModel,
  status: KnowledgeDocumentModel['status'] = version.status,
  idempotent = false
): KnowledgeDocumentResult {
  return {
    id: document.id,
    documentVersionId: version.id,
    sourceId: document.sourceId,
    version: version.version,
    status,
    contentType: version.contentType,
    contentSizeBytes: version.contentSizeBytes,
    contentHash: version.contentHash,
    createdAt: version.createdAt.toISOString(),
    idempotent
  };
}

function optionalUuid(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !uuidPattern.test(value)) throw invalidInput();
  return value;
}

function rejectUnknownFields(value: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw invalidInput();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function invalidInput(): AppError {
  return new AppError(400, 'KNOWLEDGE_INVALID_INPUT', 'Knowledge ingestion input is invalid.');
}

function knowledgeErrorCode(error: unknown, fallback: 'KNOWLEDGE_INVALID_INPUT'): string {
  if (error instanceof AppError && error.code.startsWith('KNOWLEDGE_')) return error.code;
  return fallback;
}

function forbidden(): AppError {
  return new AppError(403, 'KNOWLEDGE_SCOPE_FORBIDDEN', 'Knowledge scope is not available to this user.');
}

function sourceNotFound(): AppError {
  return new AppError(404, 'KNOWLEDGE_SOURCE_NOT_FOUND', 'Knowledge source was not found.');
}

function documentNotFound(): AppError {
  return new AppError(404, 'KNOWLEDGE_DOCUMENT_NOT_FOUND', 'Knowledge document was not found.');
}
