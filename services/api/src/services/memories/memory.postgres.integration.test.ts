import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { Op, QueryTypes } from 'sequelize';

import { loadEnv } from '../../config/env.js';
import { closeDatabase, getDatabaseConfig, getDatabaseModels, initializeDatabase } from '../../database/sequelize.js';
import { createApp } from '../../app.js';
import { MemoryRepository } from './memory.repository.js';
import { MemoryService } from './memory.service.js';
import { EmbeddingError } from '../embeddings/embedding.errors.js';
import { EmbeddingProviderRegistry } from '../embeddings/embedding.registry.js';
import { EmbeddingService } from '../embeddings/embedding.service.js';
import { MemoryEmbeddingRepository } from '../embeddings/memory-embedding.repository.js';
import { TestEmbeddingProvider } from '../embeddings/providers/test-embedding.provider.js';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';
const limits = { maxItems: 50, maxValueSize: 10000, maxDescriptionSize: 2000, maxMetadataSize: 10000 };

test('PostgreSQL memory API enforces ownership, scope, lifecycle, expiration, and constraints', { skip: !enabled }, async () => {
  process.env.NODE_ENV = 'test';
  process.env.DEV_AUTH_ENABLED = 'true';
  const loaded = loadEnv();
  const config = {
    ...loaded,
    backend: {
      ...loaded.backend,
      developmentAuthEnabled: true,
      redisEnabled: false,
      redisRequired: false,
      aiEngineEnabled: false
    }
  };
  const sequelize = await initializeDatabase('test');
  const models = getDatabaseModels();
  const service = new MemoryService(new MemoryRepository(models), limits);
  const suffix = randomUUID();
  const userIds: string[] = [];
  const projectIds: string[] = [];
  const conversationIds: string[] = [];
  const memoryIds: string[] = [];
  const embeddingIds: string[] = [];
  let server: ReturnType<typeof createServer> | undefined;

  try {
    const info = await sequelize.query<{ database: string; user: string }>(
      'SELECT current_database() AS database, current_user AS user',
      { type: QueryTypes.SELECT }
    );
    assert.equal(info[0]?.database, 'aios_test');
    assert.equal(info[0]?.user, getDatabaseConfig('test').username);

    const userA = await models.User.create({ email: `memory-a-${suffix}@example.test`, displayName: 'Memory User A' });
    userIds.push(userA.id);
    const userB = await models.User.create({ email: `memory-b-${suffix}@example.test`, displayName: 'Memory User B' });
    userIds.push(userB.id);
    const projectA = await models.Project.create({ ownerId: userA.id, name: `Memory Project A ${suffix}` });
    projectIds.push(projectA.id);
    const projectB = await models.Project.create({ ownerId: userB.id, name: `Memory Project B ${suffix}` });
    projectIds.push(projectB.id);
    const conversationA = await models.Conversation.create({ userId: userA.id, projectId: projectA.id, title: 'Memory conversation A' });
    conversationIds.push(conversationA.id);
    const conversationB = await models.Conversation.create({ userId: userB.id, projectId: projectB.id, title: 'Memory conversation B' });
    conversationIds.push(conversationB.id);

    const userMemory = await service.createMemory(userA.id, {
      scope: 'USER',
      type: 'USER_PREFERENCE',
      key: ' Preferred Language ',
      value: { language: 'TypeScript' },
      source: 'USER_EXPLICIT',
      confidence: 1,
      importance: 0.9,
      description: 'Prefers TypeScript.',
      metadata: { creationReason: 'explicit user preference' }
    }, { requestId: 'postgres-memory-create' });
    memoryIds.push(userMemory.id);
    assert.equal(userMemory.key, 'preferred_language');
    assert.equal(userMemory.userId, userA.id);

    const embeddingRegistry = new EmbeddingProviderRegistry();
    embeddingRegistry.register(new TestEmbeddingProvider());
    const embeddingService = new EmbeddingService(
      embeddingRegistry,
      'test',
      'test-embedding-v1',
      { maxBatchSize: 32, maxInputLength: 10000, requestTimeoutMs: 1000, maxRetries: 1, defaultDimensions: 16 },
      new MemoryEmbeddingRepository(models)
    );
    const storedEmbedding = await embeddingService.embedMemory(userA.id, userMemory.id, 'postgres-embedding-request');
    embeddingIds.push(storedEmbedding.id);
    assert.equal(storedEmbedding.memoryId, userMemory.id);
    assert.equal(storedEmbedding.provider, 'test');
    assert.equal(storedEmbedding.model, 'test-embedding-v1');
    assert.equal(storedEmbedding.dimensions, 16);
    assert.match(storedEmbedding.contentHash, /^[0-9a-f]{64}$/);
    const storedEmbeddingRow = await models.MemoryEmbedding.findByPk(storedEmbedding.id);
    assert.equal(storedEmbeddingRow?.vector.length, 16);
    assert.equal((await new MemoryEmbeddingRepository(models).getById(userA.id, storedEmbedding.id))?.id, storedEmbedding.id);
    await assert.rejects(
      () => embeddingService.embedMemory(userB.id, userMemory.id, 'postgres-embedding-cross-user'),
      (error: Error & { code?: string }) => error.code === 'MEMORY_NOT_FOUND'
    );
    await assert.rejects(
      () => embeddingService.embedMemory(userA.id, userMemory.id, 'postgres-embedding-conflict'),
      (error: Error) => error instanceof EmbeddingError && error.code === 'EMBEDDING_CONFLICT'
    );
    await assert.rejects(() => models.MemoryEmbedding.create({
      userId: userB.id,
      memoryId: userMemory.id,
      sourceType: 'MEMORY',
      sourceId: userMemory.id,
      provider: 'test',
      model: 'test-embedding-v1',
      dimensions: 16,
      vector: Array.from({ length: 16 }, () => 0.25),
      contentHash: 'a'.repeat(64),
      embeddingVersion: 'v1',
      metadata: {}
    }, { validate: false }));
    const directEmbedding = {
      userId: userA.id,
      memoryId: userMemory.id,
      sourceType: 'MEMORY' as const,
      sourceId: userMemory.id,
      provider: 'test',
      model: 'test-embedding-v1',
      dimensions: 16,
      vector: Array.from({ length: 16 }, () => 0.25),
      contentHash: 'b'.repeat(64),
      embeddingVersion: 'v1',
      metadata: {}
    };
    await assert.rejects(() => models.MemoryEmbedding.create({
      ...directEmbedding,
      vector: [0.25]
    }, { validate: false }));
    await assert.rejects(() => models.MemoryEmbedding.create({
      ...directEmbedding,
      sourceId: randomUUID()
    }, { validate: false }));
    await assert.rejects(() => models.MemoryEmbedding.create({
      ...directEmbedding,
      contentHash: 'x'.repeat(64)
    }, { validate: false }));

    const projectMemory = await service.createMemory(userA.id, {
      scope: 'PROJECT', type: 'PROJECT_PREFERENCE', projectId: projectA.id,
      key: 'timezone', value: 'UTC', source: 'USER_EXPLICIT', importance: 0.8
    }, { requestId: 'postgres-memory-project' });
    memoryIds.push(projectMemory.id);
    const conversationMemory = await service.createMemory(userA.id, {
      scope: 'CONVERSATION', type: 'TASK_CONTEXT', conversationId: conversationA.id,
      key: 'timezone', value: 'UTC', source: 'USER_EXPLICIT', importance: 0.7
    }, { requestId: 'postgres-memory-conversation' });
    memoryIds.push(conversationMemory.id);
    assert.notEqual(projectMemory.id, conversationMemory.id);

    await assert.rejects(
      () => service.createMemory(userA.id, {
        scope: 'USER', type: 'USER_PREFERENCE', key: 'preferred-language',
        value: 'Duplicate', source: 'USER_EXPLICIT'
      }, { requestId: 'postgres-memory-conflict' }),
      (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 409 && error.code === 'MEMORY_CONFLICT'
    );

    await assert.rejects(
      () => service.createMemory(userA.id, {
        scope: 'PROJECT', type: 'PROJECT_FACT', projectId: projectB.id,
        key: 'other_owner_project', value: 'blocked', source: 'USER_EXPLICIT'
      }, { requestId: 'postgres-memory-project-denial' }),
      (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 404
    );
    await assert.rejects(
      () => service.createMemory(userA.id, {
        scope: 'CONVERSATION', type: 'TASK_CONTEXT', conversationId: conversationB.id,
        key: 'other_owner_conversation', value: 'blocked', source: 'USER_EXPLICIT'
      }, { requestId: 'postgres-memory-conversation-denial' }),
      (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 404
    );
    await assert.rejects(
      () => service.createMemory(userA.id, {
        scope: 'PROJECT', type: 'PROJECT_FACT', key: 'missing_project',
        value: 'blocked', source: 'USER_EXPLICIT'
      }, { requestId: 'postgres-memory-scope-invalid' }),
      (error: Error & { code?: string }) => error.code === 'MEMORY_SCOPE_INVALID'
    );

    const expired = await service.createMemory(userA.id, {
      scope: 'USER', type: 'USER_FACT', key: 'expired_context', value: { state: 'old' },
      source: 'SYSTEM_CREATED', expiresAt: '2020-01-01T00:00:00.000Z'
    }, { requestId: 'postgres-memory-expired' });
    memoryIds.push(expired.id);
    const futureExpiring = await service.createMemory(userA.id, {
      scope: 'USER', type: 'USER_FACT', key: 'future_context', value: { state: 'current' },
      source: 'SYSTEM_CREATED', expiresAt: '2099-01-01T00:00:00.000Z'
    }, { requestId: 'postgres-memory-future-expiry' });
    memoryIds.push(futureExpiring.id);
    const inactive = await models.Memory.create({
      userId: userA.id, projectId: null, conversationId: null, scope: 'USER', type: 'USER_FACT',
      key: 'inactive_context', value: 'inactive', description: null, status: 'INACTIVE',
      source: 'IMPORTED', confidence: 0.5, importance: 0.4, metadata: {}, expiresAt: null
    });
    memoryIds.push(inactive.id);
    const archived = await models.Memory.create({
      userId: userA.id, projectId: null, conversationId: null, scope: 'USER', type: 'USER_FACT',
      key: 'archived_context', value: 'archived', description: null, status: 'ARCHIVED',
      source: 'IMPORTED', confidence: 0.5, importance: 0.4, metadata: {}, expiresAt: null
    });
    memoryIds.push(archived.id);

    const activePage = await service.listMemories(userA.id, { scope: 'USER', status: 'ACTIVE', limit: '10' }, { requestId: 'postgres-memory-list' });
    assert.ok(activePage.items.some((item) => item.id === userMemory.id));
    assert.ok(activePage.items.some((item) => item.id === futureExpiring.id));
    assert.ok(!activePage.items.some((item) => item.id === expired.id));
    assert.ok(!activePage.items.some((item) => item.id === inactive.id));
    assert.ok(!activePage.items.some((item) => item.id === archived.id));
    const unfilteredPage = await service.listMemories(userA.id, { limit: '50' }, { requestId: 'postgres-memory-list-all' });
    assert.ok(!unfilteredPage.items.some((item) => item.id === expired.id));
    assert.ok(unfilteredPage.items.some((item) => item.id === inactive.id));
    assert.ok(unfilteredPage.items.some((item) => item.id === archived.id));

    const updated = await service.updateMemory(userA.id, userMemory.id, {
      value: { language: 'TypeScript', framework: 'Angular' },
      description: 'Prefers TypeScript and Angular.',
      importance: 0.95,
      confidence: 0.98,
      metadata: { creationReason: 'user confirmation' }
    }, { requestId: 'postgres-memory-update' });
    assert.equal((updated.value as { framework?: string }).framework, 'Angular');
    assert.equal(updated.importance, 0.95);

    const pageOne = await service.listMemories(userA.id, { scope: 'USER', status: 'ACTIVE', limit: 1 }, { requestId: 'postgres-memory-page-1' });
    assert.equal(pageOne.items.length, 1);
    assert.ok(pageOne.nextCursor);
    const pageTwo = await service.listMemories(userA.id, { scope: 'USER', status: 'ACTIVE', limit: 1, cursor: pageOne.nextCursor! }, { requestId: 'postgres-memory-page-2' });
    assert.equal(pageTwo.items.length, 1);
    assert.notEqual(pageOne.items[0].id, pageTwo.items[0].id);

    const ownRead = await service.getMemory(userA.id, userMemory.id, { requestId: 'postgres-memory-read' });
    assert.equal(ownRead.id, userMemory.id);
    await assert.rejects(
      () => service.getMemory(userB.id, userMemory.id, { requestId: 'postgres-memory-cross-user-read' }),
      (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 404 && error.code === 'MEMORY_NOT_FOUND'
    );

    const archivedResult = await service.archiveMemory(userA.id, userMemory.id, { requestId: 'postgres-memory-archive' });
    assert.equal(archivedResult.status, 'ARCHIVED');
    assert.equal((await service.archiveMemory(userA.id, userMemory.id, { requestId: 'postgres-memory-archive-again' })).status, 'ARCHIVED');
    await assert.rejects(
      () => service.updateMemory(userA.id, userMemory.id, { value: 'cannot change' }, { requestId: 'postgres-memory-update-archived' }),
      (error: Error & { code?: string }) => error.code === 'MEMORY_ARCHIVED'
    );

    await assert.rejects(() => models.Memory.create({
      userId: userA.id, projectId: projectB.id, conversationId: null, scope: 'PROJECT', type: 'PROJECT_FACT',
      key: 'cross_owner_fk', value: 'blocked', description: null, status: 'ACTIVE', source: 'USER_EXPLICIT',
      confidence: 1, importance: 0.5, metadata: {}, expiresAt: null
    }, { validate: false }));
    await assert.rejects(() => models.Memory.create({
      userId: userA.id, projectId: null, conversationId: null, scope: 'NOT_A_SCOPE' as never, type: 'USER_FACT',
      key: 'invalid_enum', value: 'blocked', description: null, status: 'ACTIVE', source: 'USER_EXPLICIT',
      confidence: 1, importance: 0.5, metadata: {}, expiresAt: null
    }, { validate: false }));
    await assert.rejects(() => models.Memory.create({
      userId: userA.id, projectId: null, conversationId: null, scope: 'USER', type: 'USER_FACT',
      key: 'invalid_confidence', value: 'blocked', description: null, status: 'ACTIVE', source: 'USER_EXPLICIT',
      confidence: 1.5, importance: 0.5, metadata: {}, expiresAt: null
    }, { validate: false }));

    const app = createApp(config, { memoryService: service });
    server = createServer(app);
    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject);
      server?.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Memory API test server did not bind.');
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const callApi = (path: string, userId: string, init: RequestInit = {}) => fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        'x-development-user-id': userId,
        ...(init.headers ?? {})
      }
    });
    const requestId = 'memory-api-request-correlation';
    const apiCreate = await callApi('/api/v1/memories', userA.id, {
      method: 'POST',
      headers: { 'X-Request-ID': requestId },
      body: JSON.stringify({
        scope: 'USER', type: 'USER_PREFERENCE', key: 'api_saved',
        value: { concise: true }, source: 'USER_EXPLICIT'
      })
    });
    assert.equal(apiCreate.status, 201);
    assert.equal(apiCreate.headers.get('x-request-id'), requestId);
    const createEnvelope = await apiCreate.json() as { success: boolean; data: { id: string; userId: string; key: string }; requestId: string };
    assert.equal(createEnvelope.success, true);
    assert.equal(createEnvelope.requestId, requestId);
    assert.equal(createEnvelope.data.userId, userA.id);
    assert.equal(createEnvelope.data.key, 'api_saved');
    memoryIds.push(createEnvelope.data.id);

    const apiRead = await callApi(`/api/v1/memories/${createEnvelope.data.id}`, userA.id);
    assert.equal(apiRead.status, 200);
    const readEnvelope = await apiRead.json() as { success: boolean; data: { id: string } };
    assert.equal(readEnvelope.data.id, createEnvelope.data.id);

    const apiList = await callApi('/api/v1/memories?scope=USER&status=ACTIVE&key=api_saved', userA.id);
    assert.equal(apiList.status, 200);
    const listEnvelope = await apiList.json() as { data: { items: Array<{ id: string }> } };
    assert.ok(listEnvelope.data.items.some((item) => item.id === createEnvelope.data.id));

    const apiUpdate = await callApi(`/api/v1/memories/${createEnvelope.data.id}`, userA.id, {
      method: 'PATCH',
      body: JSON.stringify({ value: { concise: true, confirmed: true } })
    });
    assert.equal(apiUpdate.status, 200);

    const forgedIdentity = await callApi('/api/v1/memories', userA.id, {
      method: 'POST',
      body: JSON.stringify({
        userId: userB.id, scope: 'USER', type: 'USER_FACT', key: 'forged',
        value: 'blocked', source: 'USER_EXPLICIT'
      })
    });
    assert.equal(forgedIdentity.status, 400);
    const crossUserApiRead = await callApi(`/api/v1/memories/${createEnvelope.data.id}`, userB.id);
    assert.equal(crossUserApiRead.status, 404);
    const apiArchive = await callApi(`/api/v1/memories/${createEnvelope.data.id}/archive`, userA.id, { method: 'POST', body: '{}' });
    assert.equal(apiArchive.status, 200);
    const archiveEnvelope = await apiArchive.json() as { data: { status: string } };
    assert.equal(archiveEnvelope.data.status, 'ARCHIVED');

    const catalog = await sequelize.query<{ constraint_name: string }>(
      "SELECT constraint_name FROM information_schema.table_constraints WHERE table_schema = 'public' AND table_name = 'memories'",
      { type: QueryTypes.SELECT }
    );
    const constraintNames = new Set(catalog.map((row) => row.constraint_name));
    for (const name of [
      'memories_scope_ownership_check', 'memories_scope_check', 'memories_type_check', 'memories_status_check',
      'memories_source_check', 'memories_confidence_check', 'memories_importance_check',
      'memories_project_user_fkey', 'memories_conversation_user_fkey'
    ]) assert.ok(constraintNames.has(name), `missing PostgreSQL constraint ${name}`);
    const indexes = await sequelize.query<{ indexname: string }>(
      "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'memories'",
      { type: QueryTypes.SELECT }
    );
    const indexNames = new Set(indexes.map((row) => row.indexname));
    for (const name of [
      'memories_active_user_key_unique', 'memories_active_project_key_unique',
      'memories_active_conversation_key_unique', 'memories_user_status_importance_updated_idx'
    ]) assert.ok(indexNames.has(name), `missing PostgreSQL index ${name}`);
  } finally {
    if (server) await new Promise<void>((resolve) => server?.close(() => resolve()));
    if (embeddingIds.length) await models.MemoryEmbedding.destroy({ where: { id: { [Op.in]: embeddingIds } } });
    if (memoryIds.length) await models.Memory.destroy({ where: { id: { [Op.in]: memoryIds } } });
    if (conversationIds.length) await models.Conversation.destroy({ where: { id: { [Op.in]: conversationIds } } });
    if (projectIds.length) await models.Project.destroy({ where: { id: { [Op.in]: projectIds } } });
    if (userIds.length) await models.User.destroy({ where: { id: { [Op.in]: userIds } } });
    await closeDatabase();
  }
});
