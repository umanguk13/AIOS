import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Op, QueryTypes } from 'sequelize';
import { loadEnv } from '../../config/env.js';
import { createApp } from '../../app.js';
import { closeDatabase, getDatabaseConfig, getDatabaseModels, initializeDatabase } from '../../database/sequelize.js';
import { LocalKnowledgeContentStore } from './knowledge-content.store.js';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';

test('PostgreSQL knowledge ingestion and processing authorize owners and persist verified chunks', {
  skip: !enabled
}, async () => {
  process.env.NODE_ENV = 'test';
  process.env.DEV_AUTH_ENABLED = 'true';
  const storageRoot = await mkdtemp(path.join(os.tmpdir(), 'aios-knowledge-integration-'));
  process.env.KNOWLEDGE_STORAGE_ROOT = storageRoot;
  const config = loadEnv();
  assert.equal(config.backend.dbName, 'aios_test');
  const sequelize = await initializeDatabase('test');
  const models = getDatabaseModels();
  const suffix = randomUUID();
  const users: string[] = [];
  const projects: string[] = [];
  const conversations: string[] = [];
  const sources: string[] = [];
  const documents: string[] = [];
  let server: ReturnType<typeof createServer> | undefined;

  try {
    const role = await sequelize.query<{ current_user: string; is_superuser: boolean; can_create_db: boolean }>(
      'SELECT current_user, rolsuper AS is_superuser, rolcreatedb AS can_create_db FROM pg_roles WHERE rolname = current_user',
      { type: QueryTypes.SELECT }
    );
    const expectedRole = getDatabaseConfig('test').username;
    const isPostgresAdmin = expectedRole === 'postgres';
    assert.equal(role[0]?.current_user, expectedRole);
    assert.equal(role[0]?.is_superuser, isPostgresAdmin);
    assert.equal(role[0]?.can_create_db, isPostgresAdmin);

    const migratedColumns = await sequelize.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name
       FROM information_schema.columns
       WHERE table_schema = current_schema()
         AND table_name IN ('knowledge_sources', 'knowledge_documents', 'knowledge_document_versions', 'knowledge_document_chunks')`,
      { type: QueryTypes.SELECT }
    );
    const columnNames = new Set(migratedColumns.map(({ table_name, column_name }) => `${table_name}.${column_name}`));
    for (const required of [
      'knowledge_sources.owner_id',
      'knowledge_sources.scope',
      'knowledge_documents.source_id',
      'knowledge_documents.current_version',
      'knowledge_document_versions.document_id',
      'knowledge_document_versions.storage_reference',
      'knowledge_document_versions.content_hash',
      'knowledge_document_chunks.document_version_id',
      'knowledge_document_chunks.logical_id',
      'knowledge_document_chunks.content_hash'
    ]) assert.ok(columnNames.has(required), `Missing expected migration column ${required}`);
    const migrationConstraints = await sequelize.query<{ conname: string }>(
      `SELECT conname FROM pg_constraint
       WHERE conrelid IN ('knowledge_sources'::regclass, 'knowledge_documents'::regclass, 'knowledge_document_versions'::regclass, 'knowledge_document_chunks'::regclass)`,
      { type: QueryTypes.SELECT }
    );
    const constraintNames = new Set(migrationConstraints.map(({ conname }) => conname));
    for (const required of [
      'knowledge_sources_project_owner_fkey',
      'knowledge_documents_source_owner_fkey',
      'knowledge_documents_current_version_fkey',
      'knowledge_document_versions_document_owner_fkey',
      'knowledge_document_chunks_document_owner_scope_fkey',
      'knowledge_document_chunks_version_document_owner_fkey',
      'knowledge_document_chunks_hash_check'
    ]) assert.ok(constraintNames.has(required), `Missing expected migration constraint ${required}`);
    const migrationIndexes = await sequelize.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes
       WHERE schemaname = current_schema()
         AND tablename IN ('knowledge_sources', 'knowledge_documents', 'knowledge_document_versions', 'knowledge_document_chunks')`,
      { type: QueryTypes.SELECT }
    );
    const indexNames = new Set(migrationIndexes.map(({ indexname }) => indexname));
    for (const required of [
      'knowledge_document_versions_document_version_unique',
      'knowledge_document_versions_document_hash_unique',
      'knowledge_documents_owner_status_idx',
      'knowledge_document_chunks_version_sequence_unique',
      'knowledge_document_chunks_logical_id_unique'
    ]) assert.ok(indexNames.has(required), `Missing expected migration index ${required}`);

    const userA = await models.User.create({ email: `knowledge-a-${suffix}@example.test`, displayName: 'Knowledge User A' });
    users.push(userA.id);
    const userB = await models.User.create({ email: `knowledge-b-${suffix}@example.test`, displayName: 'Knowledge User B' });
    users.push(userB.id);
    const projectA = await models.Project.create({ ownerId: userA.id, name: `Knowledge project ${suffix}` });
    projects.push(projectA.id);
    const conversationA = await models.Conversation.create({ userId: userA.id, projectId: projectA.id, title: 'Knowledge conversation' });
    conversations.push(conversationA.id);

    server = createServer(createApp(config));
    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject);
      server?.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Knowledge integration server did not bind.');
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const call = (url: string, userId?: string, init: RequestInit = {}) => fetch(`${baseUrl}${url}`, {
      ...init,
      headers: {
        ...(userId ? { 'x-development-user-id': userId } : {}),
        ...(init.headers ?? {})
      }
    });
    const read = async <T>(response: Response): Promise<T> => {
      const envelope = await response.json() as { data: T; error?: { code: string } };
      if (!response.ok) throw new Error(`Knowledge API returned ${response.status}: ${envelope.error?.code ?? 'unknown'}`);
      return envelope.data;
    };
    const createSource = async (userId: string, body: Record<string, unknown>) => {
      const response = await call('/api/v1/knowledge/sources', userId, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
      return { response, data: await read<{ id: string; scope: string }>(response) };
    };
    const upload = (
      userId: string | undefined,
      sourceId: string,
      filename: string,
      content: Buffer,
      documentId?: string
    ) => call('/api/v1/knowledge/documents', userId, {
      method: 'POST',
      headers: {
        'content-type': 'text/plain',
        'x-knowledge-source-id': sourceId,
        'x-knowledge-filename': filename,
        ...(documentId ? { 'x-knowledge-document-id': documentId } : {})
      },
      body: content
    });
    const processDocument = (userId: string | undefined, documentId: string, documentVersionId: string, body?: Record<string, unknown>) =>
      call(`/api/v1/knowledge/documents/${documentId}/process`, userId, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? { documentVersionId })
      });

    const unauthenticated = await call('/api/v1/knowledge/sources', undefined, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scope: 'USER', name: 'Unauthenticated' })
    });
    assert.equal(unauthenticated.status, 401);

    const spoofed = await call('/api/v1/knowledge/sources', userA.id, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scope: 'USER', name: 'Spoofed', userId: userB.id })
    });
    assert.equal(spoofed.status, 400);

    const sourceA = await createSource(userA.id, { scope: 'USER', name: `User source ${suffix}` });
    sources.push(sourceA.data.id);
    const sourceB = await createSource(userB.id, { scope: 'USER', name: `Other source ${suffix}` });
    sources.push(sourceB.data.id);
    const crossOwner = await upload(userA.id, sourceB.data.id, 'forbidden.txt', Buffer.from('must not persist'));
    assert.equal(crossOwner.status, 404);

    const system = await call('/api/v1/knowledge/sources', userA.id, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scope: 'SYSTEM', name: 'System source' })
    });
    assert.equal(system.status, 403);

    const projectSource = await createSource(userA.id, {
      scope: 'PROJECT',
      projectId: projectA.id,
      name: `Project source ${suffix}`
    });
    sources.push(projectSource.data.id);
    assert.equal((await upload(userB.id, projectSource.data.id, 'forbidden-project.txt', Buffer.from('no access'))).status, 404);
    const conversationSource = await createSource(userA.id, {
      scope: 'CONVERSATION',
      conversationId: conversationA.id,
      name: `Conversation source ${suffix}`
    });
    sources.push(conversationSource.data.id);
    assert.equal((await upload(userB.id, conversationSource.data.id, 'forbidden-conversation.txt', Buffer.from('no access'))).status, 404);

    const bytes = Buffer.from('Knowledge ingestion bytes.\n', 'utf8');
    const first = await upload(userA.id, sourceA.data.id, 'readme.txt', bytes);
    assert.equal(first.status, 201);
    const firstResult = await read<{
      id: string;
      sourceId: string;
      version: number;
      status: string;
      contentType: string;
      contentSizeBytes: number;
      contentHash: string;
      idempotent: boolean;
      storageReference?: string;
    }>(first);
    documents.push(firstResult.id);
    assert.equal(firstResult.status, 'READY');
    assert.equal(firstResult.version, 1);
    assert.equal(firstResult.contentType, 'text/plain');
    assert.equal(firstResult.contentSizeBytes, bytes.length);
    assert.equal(firstResult.contentHash, createHash('sha256').update(bytes).digest('hex'));
    assert.equal(firstResult.idempotent, false);
    assert.equal('storageReference' in firstResult, false);

    const storedVersion = await models.KnowledgeDocumentVersion.findOne({
      where: { documentId: firstResult.id, version: 1 }
    });
    assert.ok(storedVersion);
    const contentStore = new LocalKnowledgeContentStore(storageRoot);
    assert.deepEqual(await contentStore.get(storedVersion.storageReference), bytes);
    await assert.rejects(() => storedVersion.update({ contentHash: 'f'.repeat(64) }));

    const unauthenticatedProcessing = await processDocument(undefined, firstResult.id, storedVersion.id);
    assert.equal(unauthenticatedProcessing.status, 401);
    const crossOwnerProcessing = await processDocument(userB.id, firstResult.id, storedVersion.id);
    assert.equal(crossOwnerProcessing.status, 404);
    const invalidProcessing = await processDocument(userA.id, firstResult.id, storedVersion.id, {
      documentVersionId: storedVersion.id,
      ownerId: userB.id
    });
    assert.equal(invalidProcessing.status, 400);

    const processResponse = await processDocument(userA.id, firstResult.id, storedVersion.id);
    assert.equal(processResponse.status, 200);
    const processingResult = await read<{
      documentId: string;
      documentVersionId: string;
      status: string;
      chunkCount: number;
      idempotent: boolean;
    }>(processResponse);
    assert.equal(processingResult.documentId, firstResult.id);
    assert.equal(processingResult.documentVersionId, storedVersion.id);
    assert.equal(processingResult.status, 'PROCESSED');
    assert.ok(processingResult.chunkCount > 0);
    assert.equal(processingResult.idempotent, false);
    assert.equal(await models.KnowledgeDocumentChunk.count({
      where: { documentId: firstResult.id, documentVersionId: storedVersion.id, ownerId: userA.id }
    }), processingResult.chunkCount);
    assert.equal((await models.KnowledgeDocument.findByPk(firstResult.id))?.status, 'PROCESSED');

    const idempotentProcessingResponse = await processDocument(userA.id, firstResult.id, storedVersion.id);
    const idempotentProcessingResult = await read<typeof processingResult>(idempotentProcessingResponse);
    assert.equal(idempotentProcessingResult.idempotent, true);
    assert.equal(idempotentProcessingResult.chunkCount, processingResult.chunkCount);

    const corruptBytes = Buffer.from('This content will be corrupted before processing.');
    const corruptUpload = await upload(userA.id, sourceA.data.id, 'corrupt.txt', corruptBytes);
    assert.equal(corruptUpload.status, 201);
    const corruptDocument = await read<{ id: string }>(corruptUpload);
    documents.push(corruptDocument.id);
    const corruptVersion = await models.KnowledgeDocumentVersion.findOne({
      where: { documentId: corruptDocument.id, version: 1 }
    });
    assert.ok(corruptVersion);
    await contentStore.delete(corruptVersion.storageReference);
    await contentStore.put(corruptVersion.storageReference, Buffer.from('tampered bytes'));
    const integrityFailure = await processDocument(userA.id, corruptDocument.id, corruptVersion.id);
    assert.equal(integrityFailure.status, 422);
    assert.equal(await models.KnowledgeDocument.findByPk(corruptDocument.id).then((document) => document?.status), 'FAILED');
    assert.equal(await models.KnowledgeDocumentChunk.count({ where: { documentId: corruptDocument.id } }), 0);

    const persistedChunk = await models.KnowledgeDocumentChunk.findOne({
      where: { documentVersionId: storedVersion.id, ownerId: userA.id }
    });
    assert.ok(persistedChunk);
    await assert.rejects(() => sequelize.transaction(async (transaction) => {
      await models.KnowledgeDocumentChunk.destroy({
        where: { documentVersionId: storedVersion.id, ownerId: userA.id },
        transaction
      });
      await models.KnowledgeDocumentChunk.create({
        ...persistedChunk.get({ plain: true }),
        contentHash: 'invalid'
      }, { transaction });
    }));
    assert.equal(await models.KnowledgeDocumentChunk.count({
      where: { documentVersionId: storedVersion.id, ownerId: userA.id }
    }), processingResult.chunkCount);

    const [concurrentA, concurrentB] = await Promise.all([
      upload(userA.id, sourceA.data.id, 'readme.txt', bytes, firstResult.id),
      upload(userA.id, sourceA.data.id, 'readme.txt', bytes, firstResult.id)
    ]);
    assert.ok([200, 202].includes(concurrentA.status));
    assert.ok([200, 202].includes(concurrentB.status));
    assert.equal(await models.KnowledgeDocumentVersion.count({ where: { documentId: firstResult.id } }), 1);

    const changedBytes = Buffer.from('Knowledge ingestion version two.\n', 'utf8');
    const second = await upload(userA.id, sourceA.data.id, 'readme.txt', changedBytes, firstResult.id);
    assert.equal(second.status, 201);
    const secondResult = await read<{ version: number; status: string; contentHash: string }>(second);
    assert.equal(secondResult.version, 2);
    assert.equal(secondResult.status, 'READY');
    assert.equal(secondResult.contentHash, createHash('sha256').update(changedBytes).digest('hex'));
    assert.equal(await models.KnowledgeDocumentVersion.count({ where: { documentId: firstResult.id } }), 2);
    assert.equal(await models.KnowledgeDocumentChunk.count({
      where: { documentId: firstResult.id, documentVersionId: storedVersion.id }
    }), processingResult.chunkCount);
    const staleVersion = await processDocument(userA.id, firstResult.id, storedVersion.id);
    assert.equal(staleVersion.status, 409);

    const duplicateOldVersion = await upload(userA.id, sourceA.data.id, 'readme.txt', bytes, firstResult.id);
    assert.equal(duplicateOldVersion.status, 200);
    const duplicateResult = await read<{ version: number; idempotent: boolean }>(duplicateOldVersion);
    assert.equal(duplicateResult.version, 1);
    assert.equal(duplicateResult.idempotent, true);
    assert.equal(await models.KnowledgeDocument.findByPk(firstResult.id).then((document) => document?.currentVersion), 2);

    const currentVersion = await models.KnowledgeDocumentVersion.findOne({
      where: { documentId: firstResult.id, version: 2 }
    });
    assert.ok(currentVersion);
    const currentProcessing = await processDocument(userA.id, firstResult.id, currentVersion.id);
    assert.equal(currentProcessing.status, 200);
    assert.equal((await read<{ status: string }>(currentProcessing)).status, 'PROCESSED');

    const unsupported = await call('/api/v1/knowledge/documents', userA.id, {
      method: 'POST',
      headers: {
        'content-type': 'application/pdf',
        'x-knowledge-source-id': sourceA.data.id,
        'x-knowledge-filename': 'unsafe.pdf'
      },
      body: Buffer.from('not supported')
    });
    assert.equal(unsupported.status, 415);

    const dbTarget = await sequelize.query<{ database: string; role: string }>(
      'SELECT current_database() AS database, current_user AS role',
      { type: QueryTypes.SELECT }
    );
    assert.equal(dbTarget[0]?.database, 'aios_test');
    assert.equal(dbTarget[0]?.role, expectedRole);
  } finally {
    if (server) await new Promise<void>((resolve) => server?.close(() => resolve()));
    await sequelize.transaction(async (transaction) => {
      if (documents.length) {
        await models.KnowledgeDocumentChunk.destroy({
          where: { documentId: { [Op.in]: documents } },
          transaction
        });
        await models.KnowledgeDocumentVersion.destroy({
          where: { documentId: { [Op.in]: documents } },
          transaction
        });
        await models.KnowledgeDocument.destroy({
          where: { id: { [Op.in]: documents } },
          transaction
        });
      }
      if (sources.length) {
        await models.KnowledgeSource.destroy({ where: { id: { [Op.in]: sources } }, transaction });
      }
      if (conversations.length) await models.Conversation.destroy({ where: { id: { [Op.in]: conversations } }, transaction });
      if (projects.length) await models.Project.destroy({ where: { id: { [Op.in]: projects } }, transaction });
      if (users.length) await models.User.destroy({ where: { id: { [Op.in]: users } }, transaction });
    });
    await closeDatabase();
    await rm(storageRoot, { recursive: true, force: true });
  }
});
