import { Op, Transaction, type CreationAttributes } from 'sequelize';
import type { ModelRegistry } from '../../database/models/index.js';
import type { KnowledgeMetadata, KnowledgeScope } from '../rag/contracts/knowledge.contracts.js';
import type { KnowledgeSourceModel } from '../../database/models/knowledge-source.model.js';
import type { KnowledgeDocumentModel } from '../../database/models/knowledge-document.model.js';
import type { KnowledgeDocumentVersionModel } from '../../database/models/knowledge-document-version.model.js';
import type { KnowledgeDocumentChunk } from '../../database/models/knowledge-document-chunk.model.js';
import type { PersistedChunkInput } from './processing/processing.types.js';

export interface KnowledgeSourceCreateRecord {
  ownerId: string;
  projectId: string | null;
  conversationId: string | null;
  scope: KnowledgeScope;
  name: string;
  description: string | null;
  sourceType: 'UPLOAD';
  metadata: KnowledgeMetadata;
}

export interface KnowledgeSourceRepositoryPort {
  listOwned(ownerId: string, limit: number, cursor?: string): Promise<KnowledgeSourceModel[]>;
  create(record: KnowledgeSourceCreateRecord): Promise<KnowledgeSourceModel>;
  findActiveOwned(sourceId: string, ownerId: string): Promise<KnowledgeSourceModel | null>;
  findOwned(sourceId: string, ownerId: string): Promise<KnowledgeSourceModel | null>;
  update(source: KnowledgeSourceModel, values: Partial<KnowledgeSourceModel>): Promise<void>;
  projectOwnedBy(projectId: string, ownerId: string): Promise<boolean>;
  conversationOwnedBy(conversationId: string, ownerId: string): Promise<boolean>;
}

export interface KnowledgeDocumentListFilters {
  title?: string;
  status?: 'PENDING' | 'PROCESSING' | 'READY' | 'PROCESSED' | 'FAILED';
  contentType?: string;
}

export interface KnowledgeDocumentRepositoryPort {
  listOwned(ownerId: string, sourceId: string, limit: number, cursor?: string, filters?: KnowledgeDocumentListFilters): Promise<KnowledgeDocumentModel[]>;
  findOwnedDocument(documentId: string, ownerId: string): Promise<KnowledgeDocumentModel | null>;
  withTransaction<T>(callback: (transaction: Transaction) => Promise<T>): Promise<T>;
  findOwned(documentId: string, ownerId: string, transaction: Transaction, lock?: boolean): Promise<KnowledgeDocumentModel | null>;
  create(record: CreationAttributes<KnowledgeDocumentModel>, transaction: Transaction): Promise<KnowledgeDocumentModel>;
  update(document: KnowledgeDocumentModel, values: Partial<KnowledgeDocumentModel>, transaction: Transaction): Promise<void>;
}

export interface KnowledgeDocumentVersionRepositoryPort {
  listReady(ownerId: string, pairs: { documentId: string; version: number }[]): Promise<KnowledgeDocumentVersionModel[]>;
  findForDocumentHash(documentId: string, contentHash: string, transaction: Transaction, lock?: boolean): Promise<KnowledgeDocumentVersionModel | null>;
  create(record: CreationAttributes<KnowledgeDocumentVersionModel>, transaction: Transaction): Promise<KnowledgeDocumentVersionModel>;
  update(version: KnowledgeDocumentVersionModel, values: Partial<KnowledgeDocumentVersionModel>, transaction: Transaction): Promise<void>;
  getOwned(documentId: string, version: number, ownerId: string): Promise<KnowledgeDocumentVersionModel | null>;
  findOwnedVersion(documentId: string, documentVersionId: string, ownerId: string, transaction: Transaction, lock?: boolean): Promise<KnowledgeDocumentVersionModel | null>;
}

export interface KnowledgeChunkRepositoryPort {
  countForVersion(documentVersionId: string, ownerId: string, transaction: Transaction): Promise<number>;
  readPreviewForVersion(documentVersionId: string, ownerId: string, limit: number): Promise<{
    count: number;
    chunks: Pick<KnowledgeDocumentChunk, 'sequence' | 'content' | 'metadata'>[];
  }>;
  replaceForVersion(documentVersionId: string, ownerId: string, chunks: PersistedChunkInput[], transaction: Transaction): Promise<void>;
}

export class KnowledgeSourceRepository implements KnowledgeSourceRepositoryPort {
  constructor(private readonly models: ModelRegistry) {}

  listOwned(ownerId: string, limit: number, cursor?: string) {
    return this.models.KnowledgeSource.findAll({
      where: { ownerId, status: 'ACTIVE', sourceType: 'UPLOAD', scope: ['USER', 'PROJECT', 'CONVERSATION'],
        ...(cursor ? { id: { [Op.gt]: cursor } } : {}) },
      attributes: ['id', 'name', 'description', 'scope', 'status'], order: [['id', 'ASC']], limit
    });
  }

  create(record: KnowledgeSourceCreateRecord): Promise<KnowledgeSourceModel> {
    return this.models.KnowledgeSource.create(record);
  }

  findActiveOwned(sourceId: string, ownerId: string): Promise<KnowledgeSourceModel | null> {
    return this.models.KnowledgeSource.findOne({
      where: { id: sourceId, ownerId, status: 'ACTIVE' }
    });
  }

  findOwned(sourceId: string, ownerId: string): Promise<KnowledgeSourceModel | null> {
    return this.models.KnowledgeSource.findOne({
      where: { id: sourceId, ownerId, sourceType: 'UPLOAD', scope: ['USER', 'PROJECT', 'CONVERSATION'] }
    });
  }

  async update(source: KnowledgeSourceModel, values: Partial<KnowledgeSourceModel>): Promise<void> {
    await source.update(values);
  }

  async projectOwnedBy(projectId: string, ownerId: string): Promise<boolean> {
    return (await this.models.Project.findOne({ where: { id: projectId, ownerId }, attributes: ['id'] })) !== null;
  }

  async conversationOwnedBy(conversationId: string, ownerId: string): Promise<boolean> {
    return (await this.models.Conversation.findOne({ where: { id: conversationId, userId: ownerId }, attributes: ['id'] })) !== null;
  }
}

export class KnowledgeDocumentRepository implements KnowledgeDocumentRepositoryPort {
  constructor(private readonly models: ModelRegistry) {}

  listOwned(ownerId: string, sourceId: string, limit: number, cursor?: string, filters: KnowledgeDocumentListFilters = {}) {
    return this.models.KnowledgeDocument.findAll({
      where: { ownerId, sourceId, status: { [Op.notIn]: ['DELETED', 'ARCHIVED'] },
        scope: ['USER', 'PROJECT', 'CONVERSATION'],
        ...(cursor ? { id: { [Op.gt]: cursor } } : {}),
        ...(filters.title ? { title: { [Op.iLike]: `%${filters.title.replace(/[\\%_]/g, '\\$&')}%` } } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.contentType ? { contentType: filters.contentType } : {}) },
      attributes: ['id', 'sourceId', 'title', 'contentType', 'status', 'currentVersion', 'updatedAt'],
      order: [['id', 'ASC']], limit
    });
  }

  findOwnedDocument(documentId: string, ownerId: string): Promise<KnowledgeDocumentModel | null> {
    return this.models.KnowledgeDocument.findOne({
      where: { id: documentId, ownerId, scope: ['USER', 'PROJECT', 'CONVERSATION'] }
    });
  }

  withTransaction<T>(callback: (transaction: Transaction) => Promise<T>): Promise<T> {
    return this.models.sequelize.transaction(callback);
  }

  findOwned(
    documentId: string,
    ownerId: string,
    transaction: Transaction,
    lock = false
  ): Promise<KnowledgeDocumentModel | null> {
    return this.models.KnowledgeDocument.findOne({
      where: { id: documentId, ownerId },
      transaction,
      ...(lock ? { lock: transaction.LOCK.UPDATE } : {})
    });
  }

  create(record: CreationAttributes<KnowledgeDocumentModel>, transaction: Transaction): Promise<KnowledgeDocumentModel> {
    return this.models.KnowledgeDocument.create(record, { transaction });
  }

  async update(
    document: KnowledgeDocumentModel,
    values: Partial<KnowledgeDocumentModel>,
    transaction: Transaction
  ): Promise<void> {
    await document.update(values, { transaction });
  }
}

export class KnowledgeDocumentVersionRepository implements KnowledgeDocumentVersionRepositoryPort {
  constructor(private readonly models: ModelRegistry) {}

  listReady(ownerId: string, pairs: { documentId: string; version: number }[]) {
    return this.models.KnowledgeDocumentVersion.findAll({
      where: { ownerId, status: 'READY', [Op.or]: pairs }, attributes: ['id', 'documentId', 'version']
    });
  }

  findForDocumentHash(
    documentId: string,
    contentHash: string,
    transaction: Transaction,
    lock = false
  ): Promise<KnowledgeDocumentVersionModel | null> {
    return this.models.KnowledgeDocumentVersion.findOne({
      where: { documentId, contentHash },
      transaction,
      ...(lock ? { lock: transaction.LOCK.UPDATE } : {})
    });
  }

  create(
    record: CreationAttributes<KnowledgeDocumentVersionModel>,
    transaction: Transaction
  ): Promise<KnowledgeDocumentVersionModel> {
    return this.models.KnowledgeDocumentVersion.create(record, { transaction });
  }

  async update(
    version: KnowledgeDocumentVersionModel,
    values: Partial<KnowledgeDocumentVersionModel>,
    transaction: Transaction
  ): Promise<void> {
    await version.update(values, { transaction });
  }

  getOwned(documentId: string, version: number, ownerId: string): Promise<KnowledgeDocumentVersionModel | null> {
    return this.models.KnowledgeDocumentVersion.findOne({
      where: { documentId, version, ownerId }
    });
  }

  findOwnedVersion(
    documentId: string,
    documentVersionId: string,
    ownerId: string,
    transaction: Transaction,
    lock = false
  ): Promise<KnowledgeDocumentVersionModel | null> {
    return this.models.KnowledgeDocumentVersion.findOne({
      where: { id: documentVersionId, documentId, ownerId },
      transaction,
      ...(lock ? { lock: transaction.LOCK.UPDATE } : {})
    });
  }
}

export class KnowledgeChunkRepository implements KnowledgeChunkRepositoryPort {
  constructor(private readonly models: ModelRegistry) {}

  countForVersion(documentVersionId: string, ownerId: string, transaction: Transaction): Promise<number> {
    return this.models.KnowledgeDocumentChunk.count({
      where: { documentVersionId, ownerId },
      transaction
    });
  }

  async readPreviewForVersion(documentVersionId: string, ownerId: string, limit: number) {
    const result = await this.models.KnowledgeDocumentChunk.findAndCountAll({
      where: { documentVersionId, ownerId },
      attributes: ['sequence', 'content', 'metadata'],
      order: [['sequence', 'ASC']],
      limit
    });
    return { count: result.count, chunks: result.rows };
  }

  async replaceForVersion(
    documentVersionId: string,
    ownerId: string,
    chunks: PersistedChunkInput[],
    transaction: Transaction
  ): Promise<void> {
    await this.models.KnowledgeDocumentChunk.destroy({
      where: { documentVersionId, ownerId },
      transaction
    });
    await this.models.KnowledgeDocumentChunk.bulkCreate(chunks, { transaction, validate: true });
  }
}
