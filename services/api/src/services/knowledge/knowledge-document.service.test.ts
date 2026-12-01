import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';
import type { Logger } from '../../logging/logger.js';
import type {
  KnowledgeDocumentRepositoryPort,
  KnowledgeDocumentVersionRepositoryPort,
  KnowledgeSourceRepositoryPort
} from './knowledge.repository.js';
import { KnowledgeDocumentService } from './knowledge-document.service.js';
import type { KnowledgeContentStore } from './knowledge-content.store.js';
import type { KnowledgeSourceModel } from '../../database/models/knowledge-source.model.js';
import type { KnowledgeDocumentModel } from '../../database/models/knowledge-document.model.js';
import type { KnowledgeDocumentVersionModel } from '../../database/models/knowledge-document-version.model.js';

const USER = '00000000-0000-4000-8000-000000000001';
const SOURCE = '00000000-0000-4000-8000-000000000002';
const context = { userId: USER, requestId: 'request-1', executionId: 'execution-1' };
const logger: Logger = { debug() {}, info() {}, warn() {}, error() {} };

function createService(): KnowledgeDocumentService {
  const sources = {
    create: async () => { throw new Error('Unexpected source creation.'); },
    findActiveOwned: async () => null,
    projectOwnedBy: async () => false,
    conversationOwnedBy: async () => false
  } as unknown as KnowledgeSourceRepositoryPort;
  const documents = {} as KnowledgeDocumentRepositoryPort;
  const versions = {} as KnowledgeDocumentVersionRepositoryPort;
  const store = {} as KnowledgeContentStore;
  return new KnowledgeDocumentService(sources, documents, versions, store, {
    maxDocumentSizeBytes: 100,
    maxMetadataBytes: 1024
  }, logger);
}

function errorCode(expected: string) {
  return (error: unknown): boolean => error instanceof AppError && error.code === expected;
}

test('document input accepts each supported text type and rejects unsupported or mismatched types', async () => {
  const service = createService();
  const validCases = [
    ['note.txt', 'text/plain', 'plain text'],
    ['note.md', 'text/markdown', '# markdown'],
    ['data.json', 'application/json', '{"valid":true}'],
    ['data.csv', 'text/csv', 'name,value\none,1']
  ] as const;

  for (const [filename, contentType, content] of validCases) {
    await assert.rejects(
      () => service.ingest(USER, { sourceId: SOURCE, filename, contentType, content: Buffer.from(content) }, context),
      errorCode('KNOWLEDGE_SOURCE_NOT_FOUND')
    );
  }

  const invalidCases = [
    { filename: 'note.pdf', contentType: 'application/pdf', content: Buffer.from('not a pdf') },
    { filename: 'note.md', contentType: 'text/plain', content: Buffer.from('mismatched') },
    { filename: '../note.txt', contentType: 'text/plain', content: Buffer.from('traversal') },
    { filename: 'C:\\note.txt', contentType: 'text/plain', content: Buffer.from('absolute') },
    { filename: 'empty.txt', contentType: 'text/plain', content: Buffer.alloc(0) },
    { filename: 'bad.json', contentType: 'application/json', content: Buffer.from('{invalid}') },
    { filename: 'binary.txt', contentType: 'text/plain', content: Buffer.from([0xff, 0xfe]) }
  ];

  for (const input of invalidCases) {
    await assert.rejects(
      () => service.ingest(USER, { sourceId: SOURCE, ...input }, context),
      errorCode(input.content.length === 0 ? 'KNOWLEDGE_INVALID_INPUT'
        : input.contentType === 'application/pdf' ? 'KNOWLEDGE_UNSUPPORTED_TYPE' : 'KNOWLEDGE_INVALID_INPUT')
    );
  }
});

test('document input enforces the configured non-zero size limit', async () => {
  const service = createService();
  await assert.rejects(
    () => service.ingest(USER, {
      sourceId: SOURCE,
      filename: 'large.txt',
      contentType: 'text/plain',
      content: Buffer.alloc(101, 'a')
    }, context),
    errorCode('KNOWLEDGE_DOCUMENT_TOO_LARGE')
  );
});

test('source creation rejects caller identity, unsafe metadata, and normal-user system scope', async () => {
  const service = createService();
  await assert.rejects(
    () => service.createSource(USER, { userId: USER, scope: 'USER', name: 'Notes' }, context),
    errorCode('KNOWLEDGE_INVALID_INPUT')
  );
  await assert.rejects(
    () => service.createSource(USER, { scope: 'USER', name: 'Notes', metadata: { apiKey: 'private' } }, context),
    errorCode('KNOWLEDGE_INVALID_INPUT')
  );
  await assert.rejects(
    () => service.createSource(USER, { scope: 'SYSTEM', name: 'System' }, context),
    errorCode('KNOWLEDGE_SCOPE_FORBIDDEN')
  );
  await assert.rejects(
    () => service.ingest(USER, {
      sourceId: SOURCE,
      filename: 'note.txt',
      contentType: 'text/plain',
      content: Buffer.from('owner context')
    }, { ...context, userId: '00000000-0000-4000-8000-000000000099' }),
    errorCode('KNOWLEDGE_UNAUTHORIZED')
  );
});

test('storage failures mark records FAILED, clean up, and never log document text', async () => {
  const content = Buffer.from('private ingestion body');
  const fixture = createPersistingService({ putError: true });
  await assert.rejects(
    () => fixture.service.ingest(USER, {
      sourceId: SOURCE,
      filename: 'private.txt',
      contentType: 'text/plain',
      content
    }, context),
    errorCode('KNOWLEDGE_STORAGE_FAILED')
  );
  assert.equal(fixture.documents[0]?.status, 'FAILED');
  assert.equal(fixture.versions[0]?.status, 'FAILED');
  assert.equal(fixture.store.deleted, true);
  assert.equal(JSON.stringify(fixture.events).includes(content.toString('utf8')), false);
});

test('storage integrity failures do not mark a version READY', async () => {
  const fixture = createPersistingService({ corruptRead: true });
  await assert.rejects(
    () => fixture.service.ingest(USER, {
      sourceId: SOURCE,
      filename: 'integrity.txt',
      contentType: 'text/plain',
      content: Buffer.from('expected content')
    }, context),
    errorCode('KNOWLEDGE_INTEGRITY_FAILED')
  );
  assert.equal(fixture.documents[0]?.status, 'FAILED');
  assert.equal(fixture.versions[0]?.status, 'FAILED');
  assert.equal(fixture.store.deleted, true);
});

test('knowledge browsing returns only owned metadata and a processable current version handle', async () => {
  const { service } = createPersistingService({});
  const upload = await service.ingest(USER, {
    sourceId: SOURCE, filename: 'notes.txt', contentType: 'text/plain', content: Buffer.from('expected content')
  }, context);
  assert.ok(upload.documentVersionId);
  assert.deepEqual(await service.listSources(USER, {}, context), {
    nextCursor: null, items: [{ id: SOURCE, name: 'Unit source', description: null, scope: 'USER', status: 'ACTIVE' }]
  });
  const page = await service.listDocuments(USER, { sourceId: SOURCE }, context);
  assert.equal(page.items[0]?.documentVersionId, upload.documentVersionId);
  assert.deepEqual(Object.keys(page.items[0]).sort(), [
    'contentType', 'currentVersion', 'documentVersionId', 'id', 'sourceId', 'status', 'title', 'updatedAt'
  ]);
  const other = randomUUID();
  await assert.rejects(() => service.listDocuments(other, { sourceId: SOURCE }, { ...context, userId: other }),
    errorCode('KNOWLEDGE_SOURCE_NOT_FOUND'));
  for (const query of [{ ownerId: other }, { limit: '10000' }, { cursor: 'not-a-uuid' }]) {
    await assert.rejects(() => service.listSources(USER, query, context), errorCode('VALIDATION_ERROR'));
  }
});

test('metadata filters are validated and applied with owner-scoped source listing', async () => {
  const { service, documents, listFilters } = createPersistingService({});
  await service.ingest(USER, {
    sourceId: SOURCE, filename: 'notes.txt', contentType: 'text/plain', content: Buffer.from('expected content')
  }, context);
  await service.listDocuments(USER, {
    sourceId: SOURCE, title: '  Notes ', status: 'READY', contentType: 'text/plain'
  }, context);
  assert.deepEqual(listFilters.at(-1), { title: 'Notes', status: 'READY', contentType: 'text/plain' });
  assert.equal(documents.length, 1);
  await assert.rejects(() => service.listDocuments(USER, { sourceId: SOURCE, status: 'ARCHIVED' }, context),
    errorCode('KNOWLEDGE_INVALID_INPUT'));
  await assert.rejects(() => service.listDocuments(USER, { sourceId: SOURCE, contentType: 'application/pdf' }, context),
    errorCode('KNOWLEDGE_INVALID_INPUT'));
});

test('document inspection returns bounded extracted chunk preview only for the authenticated owner', async () => {
  const fixture = createPersistingService({});
  const upload = await fixture.service.ingest(USER, {
    sourceId: SOURCE, filename: 'notes.txt', contentType: 'text/plain', content: Buffer.from('expected content')
  }, context);
  const storedDocument = fixture.documents[0];
  assert.ok(storedDocument);
  Object.assign(storedDocument, { status: 'PROCESSED', processedAt: new Date() });
  const detail = await fixture.service.getDocumentDetail(USER, upload.id, context);
  assert.equal(detail.documentVersionId, upload.documentVersionId);
  assert.equal(detail.contentSizeBytes, Buffer.byteLength('expected content'));
  assert.equal(detail.chunkCount, 6);
  assert.equal(detail.extractedPreview, 'Extracted paragraph');
  assert.equal(detail.previewTruncated, true);
  const other = randomUUID();
  await assert.rejects(() => fixture.service.getDocumentDetail(other, upload.id, { ...context, userId: other }),
    errorCode('KNOWLEDGE_DOCUMENT_NOT_FOUND'));
});

test('source metadata update is owner scoped and archive deactivates the source', async () => {
  const fixture = createPersistingService({});
  const updated = await fixture.service.updateSource(USER, SOURCE, { name: 'Updated', description: 'Reviewed' }, context);
  assert.equal(updated.name, 'Updated');
  assert.equal(updated.description, 'Reviewed');
  const archived = await fixture.service.archiveSource(USER, SOURCE, context);
  assert.equal(archived.status, 'ARCHIVED');
  await assert.rejects(() => fixture.service.updateSource(USER, SOURCE, { name: 'Again' }, context),
    errorCode('KNOWLEDGE_SOURCE_NOT_FOUND'));
});

function createPersistingService(options: { putError?: boolean; corruptRead?: boolean }) {
  const source = {
    id: SOURCE,
    ownerId: USER,
    projectId: null,
    conversationId: null,
    scope: 'USER',
    name: 'Unit source',
    description: null,
    sourceType: 'UPLOAD',
    status: 'ACTIVE',
    metadata: {},
    createdAt: new Date(),
    updatedAt: new Date()
  } as unknown as KnowledgeSourceModel;
  const documents: KnowledgeDocumentModel[] = [];
  const versions: KnowledgeDocumentVersionModel[] = [];
  const events: string[] = [];
  const listFilters: Array<Record<string, unknown> | undefined> = [];
  const sources = {
    create: async () => source,
    findActiveOwned: async (id: string, ownerId: string) =>
      id === SOURCE && ownerId === USER && source.status === 'ACTIVE' ? source : null,
    findOwned: async (id: string, ownerId: string) => id === SOURCE && ownerId === USER ? source : null,
    update: async (_source: KnowledgeSourceModel, values: Partial<KnowledgeSourceModel>) => { Object.assign(source, values); },
    listOwned: async (ownerId: string) => ownerId === USER ? [source] : [],
    projectOwnedBy: async () => true,
    conversationOwnedBy: async () => true
  } as unknown as KnowledgeSourceRepositoryPort;
  const documentsRepository = {
    listOwned: async (ownerId: string, sourceId: string, _limit: number, _cursor?: string, filters?: Record<string, unknown>) => {
      listFilters.push(filters);
      return documents.filter(d => d.ownerId === ownerId && d.sourceId === sourceId);
    },
    findOwnedDocument: async (id: string, ownerId: string) =>
      documents.find(document => document.id === id && document.ownerId === ownerId) ?? null,
    withTransaction: async <T>(callback: (transaction: never) => Promise<T>) => callback({} as never),
    findOwned: async (id: string) => documents.find((item) => item.id === id) ?? null,
    create: async (record: Record<string, unknown>) => {
      const document = {
        ...record,
        id: randomUUID(),
        createdAt: new Date(),
        updatedAt: new Date()
      } as unknown as KnowledgeDocumentModel;
      documents.push(document);
      return document;
    },
    update: async (document: KnowledgeDocumentModel, values: Partial<KnowledgeDocumentModel>) => {
      Object.assign(document, values);
    }
  } as unknown as KnowledgeDocumentRepositoryPort;
  const versionsRepository = {
    listReady: async (ownerId: string, pairs: { documentId: string; version: number }[]) => versions.filter(v =>
      v.ownerId === ownerId && v.status === 'READY' && pairs.some(p => p.documentId === v.documentId && p.version === v.version)),
    findForDocumentHash: async (documentId: string, contentHash: string) =>
      versions.find((item) => item.documentId === documentId && item.contentHash === contentHash) ?? null,
    create: async (record: Record<string, unknown>) => {
      const version = {
        ...record,
        id: randomUUID(),
        createdAt: new Date(),
        updatedAt: new Date()
      } as unknown as KnowledgeDocumentVersionModel;
      versions.push(version);
      return version;
    },
    update: async (version: KnowledgeDocumentVersionModel, values: Partial<KnowledgeDocumentVersionModel>) => {
      Object.assign(version, values);
    },
    getOwned: async (documentId: string, version: number) =>
      versions.find((item) => item.documentId === documentId && item.version === version) ?? null
  } as unknown as KnowledgeDocumentVersionRepositoryPort;
  const store = {
    deleted: false,
    put: async () => {
      if (options.putError) throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'Storage unavailable.');
    },
    get: async () => options.corruptRead ? Buffer.from('corrupted') : Buffer.from('expected content'),
    exists: async () => true,
    delete: async () => { store.deleted = true; }
  } as KnowledgeContentStore & { deleted: boolean };
  const chunks = {
    countForVersion: async () => 6,
    readPreviewForVersion: async () => ({
      count: 6,
      chunks: [{ sequence: 1, content: 'Extracted paragraph', metadata: { paragraphRange: { start: 1, end: 1 } } }]
    }),
    replaceForVersion: async () => undefined
  };
  const logger: Logger = {
    debug: (message) => events.push(message),
    info: (message) => events.push(message),
    warn: (message) => events.push(message),
    error: (message) => events.push(message)
  };
  return {
    service: new KnowledgeDocumentService(
      sources,
      documentsRepository,
      versionsRepository,
      store,
      { maxDocumentSizeBytes: 100, maxMetadataBytes: 1024 },
      logger,
      chunks as unknown as import('./knowledge.repository.js').KnowledgeChunkRepositoryPort
    ),
    documents,
    versions,
    events,
    store,
    listFilters
  };
}
