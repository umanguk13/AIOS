import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createSequelizeInstance } from '../../database/sequelize.js';
import { registerModels } from '../../database/models/index.js';
import type { MemoryRepositoryPort } from './memory.repository.js';
import type { Memory } from '../../database/models/memory.model.js';
import { MemoryService, normalizeMemoryKey } from './memory.service.js';

const USER = '00000000-0000-4000-8000-000000000001';
const PROJECT = '00000000-0000-4000-8000-000000000003';
const CONTEXT = { requestId: 'memory-unit-request' };
const limits = { maxItems: 50, maxValueSize: 128, maxDescriptionSize: 80, maxMetadataSize: 128 };
const sequelize = createSequelizeInstance('test');
const models = registerModels(sequelize);

after(async () => sequelize.close());

function makeMemory(overrides: Partial<Memory> = {}): Memory {
  const now = new Date('2026-10-06T00:00:00.000Z');
  return models.Memory.build({
    id: randomUUID(),
    userId: USER,
    projectId: null,
    conversationId: null,
    scope: 'USER',
    type: 'USER_PREFERENCE',
    key: 'preferred_language',
    value: 'TypeScript',
    description: null,
    status: 'ACTIVE',
    source: 'USER_EXPLICIT',
    confidence: 1,
    importance: 0.5,
    metadata: {},
    expiresAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides
  });
}

function repository(overrides: Partial<MemoryRepositoryPort> = {}): MemoryRepositoryPort {
  return {
    projectOwnedBy: async () => true,
    conversationOwnedBy: async () => true,
    create: async (values) => makeMemory(values),
    getOwnedById: async () => null,
    list: async () => [],
    getOverview: async () => ({
      totalCount: 0,
      activeCount: 0,
      archivedCount: 0,
      byType: {},
      recentlyUpdated: []
    }),
    updateOwned: async () => null,
    archiveOwned: async () => null,
    restoreOwned: async () => null,
    ...overrides
  };
}

function service(repo = repository()): MemoryService {
  return new MemoryService(repo, limits);
}

function createInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    scope: 'USER',
    type: 'USER_PREFERENCE',
    key: ' Preferred Language ',
    value: { language: 'TypeScript' },
    source: 'USER_EXPLICIT',
    ...overrides
  };
}

test('normalizes memory keys deterministically and serializes a controlled DTO', async () => {
  assert.equal(normalizeMemoryKey(' Preferred Language '), 'preferred_language');
  const result = await service().createMemory(USER, createInput(), CONTEXT);
  assert.equal(result.key, 'preferred_language');
  assert.equal(result.scope, 'USER');
  assert.equal(result.userId, USER);
  assert.equal(result.status, 'ACTIVE');
  assert.equal(result.value instanceof Object, true);
  assert.equal(result.id.length, 36);
});

test('rejects unknown identity fields and invalid scope ownership shapes', async () => {
  await assert.rejects(
    () => service().createMemory(USER, createInput({ userId: USER }), CONTEXT),
    (error: Error & { code?: string }) => error.code === 'MEMORY_VALIDATION_ERROR'
  );
  await assert.rejects(
    () => service().createMemory(USER, createInput({ projectId: PROJECT }), CONTEXT),
    (error: Error & { code?: string }) => error.code === 'MEMORY_SCOPE_INVALID'
  );
  await assert.rejects(
    () => service().createMemory(USER, createInput({ scope: 'PROJECT' }), CONTEXT),
    (error: Error & { code?: string }) => error.code === 'MEMORY_SCOPE_INVALID'
  );
  await assert.rejects(
    () => service().createMemory(USER, createInput({ scope: 'CONVERSATION', conversationId: 'bad-id' }), CONTEXT),
    (error: Error & { code?: string }) => error.code === 'MEMORY_VALIDATION_ERROR'
  );
});

test('rejects invalid key, value size, confidence, and credential-shaped metadata', async () => {
  await assert.rejects(() => service().createMemory(USER, createInput({ key: '../secret' }), CONTEXT));
  await assert.rejects(() => service().createMemory(USER, createInput({ value: 'x'.repeat(200) }), CONTEXT));
  await assert.rejects(() => service().createMemory(USER, createInput({ confidence: Number.NaN }), CONTEXT));
  await assert.rejects(() => service().createMemory(USER, createInput({ importance: 1.1 }), CONTEXT));
  await assert.rejects(() => service().createMemory(USER, createInput({ metadata: { apiKey: 'not-logged' } }), CONTEXT));
});

test('hides unauthorized project and conversation ownership as not found', async () => {
  const projectService = service(repository({ projectOwnedBy: async () => false }));
  await assert.rejects(
    () => projectService.createMemory(USER, createInput({ scope: 'PROJECT', projectId: PROJECT }), CONTEXT),
    (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 404 && error.code === 'MEMORY_NOT_FOUND'
  );

  const conversationService = service(repository({ conversationOwnedBy: async () => false }));
  await assert.rejects(
    () => conversationService.createMemory(USER, createInput({
      scope: 'CONVERSATION',
      conversationId: '00000000-0000-4000-8000-000000000004'
    }), CONTEXT),
    (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 404 && error.code === 'MEMORY_NOT_FOUND'
  );
});

test('bounds list sizes and only permits explicitly supported filters', async () => {
  await assert.rejects(() => service().listMemories(USER, { limit: '51' }, CONTEXT));
  await assert.rejects(() => service().listMemories(USER, { userId: USER }, CONTEXT));
  await assert.rejects(() => service().listMemories(USER, { projectId: PROJECT, scope: 'USER' }, CONTEXT));
});

test('does not update archived memory', async () => {
  const archived = makeMemory({ status: 'ARCHIVED' });
  const archivedRepository = repository({ getOwnedById: async () => archived });
  await assert.rejects(
    () => service(archivedRepository).updateMemory(USER, archived.id, { value: 'changed' }, CONTEXT),
    (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 409 && error.code === 'MEMORY_ARCHIVED'
  );
});

test('memory overview is derived from owner-scoped repository results', async () => {
  let queriedUserId = '';
  const recent = makeMemory();
  const memoryService = service(repository({
    getOverview: async (userId) => {
      queriedUserId = userId;
      return {
        totalCount: 3,
        activeCount: 1,
        archivedCount: 1,
        byType: { USER_PREFERENCE: 2, USER_FACT: 1 },
        recentlyUpdated: [recent]
      };
    }
  }));

  const overview = await memoryService.getOverview(USER, CONTEXT);

  assert.equal(queriedUserId, USER);
  assert.equal(overview.totalCount, 3);
  assert.equal(overview.activeCount, 1);
  assert.equal(overview.archivedCount, 1);
  assert.equal(overview.inactiveOrExpiredCount, 1);
  assert.deepEqual(overview.byType, { USER_PREFERENCE: 2, USER_FACT: 1 });
  assert.deepEqual(overview.recentlyUpdated.map((item) => item.id), [recent.id]);
});

test('restore only transitions an owner-scoped archived memory back to active', async () => {
  const archived = makeMemory({ status: 'ARCHIVED' });
  let restoreOwner = '';
  const memoryService = service(repository({
    getOwnedById: async (userId, id) => userId === USER && id === archived.id ? archived : null,
    restoreOwned: async (userId, id) => {
      restoreOwner = userId;
      return userId === USER && id === archived.id ? makeMemory({ id, status: 'ACTIVE' }) : null;
    }
  }));

  const restored = await memoryService.restoreMemory(USER, archived.id, CONTEXT);

  assert.equal(restoreOwner, USER);
  assert.equal(restored.id, archived.id);
  assert.equal(restored.status, 'ACTIVE');
});

test('restore is idempotent for active memories and rejects non-archived inactive records', async () => {
  const active = makeMemory({ status: 'ACTIVE' });
  const inactive = makeMemory({ id: randomUUID(), status: 'INACTIVE' });
  const memoryService = service(repository({
    getOwnedById: async (_userId, id) => id === active.id ? active : id === inactive.id ? inactive : null
  }));

  assert.equal((await memoryService.restoreMemory(USER, active.id, CONTEXT)).status, 'ACTIVE');
  await assert.rejects(
    () => memoryService.restoreMemory(USER, inactive.id, CONTEXT),
    (error: Error & { code?: string }) => error.code === 'MEMORY_NOT_ARCHIVED'
  );
});
