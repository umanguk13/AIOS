import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { createAuthenticationMiddleware } from '../middleware/authentication.middleware.js';
import { createErrorMiddleware } from '../middleware/error.middleware.js';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';
import type { Logger } from '../logging/logger.js';
import { DevelopmentHeaderAuthenticationService } from '../services/authentication/authentication.service.js';
import type { MemoryOverview, MemoryPage, MemoryResponse } from '../services/memories/memory.types.js';
import type { MemoryService } from '../services/memories/memory.service.js';
import { createMemoryRouter } from './memory.routes.js';

const USER = '00000000-0000-4000-8000-000000000001';
const MEMORY_ID = '00000000-0000-4000-8000-000000000002';
const logger: Logger = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined };

const memory: MemoryResponse = {
  id: MEMORY_ID,
  userId: USER,
  projectId: null,
  conversationId: null,
  scope: 'USER',
  type: 'USER_FACT',
  key: 'preferred_language',
  value: 'TypeScript',
  description: null,
  status: 'ACTIVE',
  source: 'USER_EXPLICIT',
  confidence: 1,
  importance: 0.5,
  metadata: {},
  expiresAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
};

async function withServer(service: Partial<MemoryService>, run: (url: string) => Promise<void>): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(requestIdMiddleware);
  app.use(createAuthenticationMiddleware(new DevelopmentHeaderAuthenticationService(true, 'test')));
  app.use(createMemoryRouter(service as MemoryService));
  app.use(createErrorMiddleware(logger));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('memory routes derive owner from authenticated context and reject unauthenticated overview access', async () => {
  let overviewUserId = '';
  let listUserId = '';
  let listOptions: unknown;
  const overview: MemoryOverview = {
    totalCount: 1,
    activeCount: 1,
    archivedCount: 0,
    inactiveOrExpiredCount: 0,
    byType: { USER_FACT: 1 },
    recentlyUpdated: [memory]
  };
  const page: MemoryPage = { items: [memory], nextCursor: null };
  const service: Partial<MemoryService> = {
    getOverview: async (userId) => { overviewUserId = userId; return overview; },
    listMemories: async (userId, options) => { listUserId = userId; listOptions = options; return page; }
  };

  await withServer(service, async (url) => {
    const denied = await fetch(`${url}/memories/overview`);
    assert.equal(denied.status, 401);

    const summary = await fetch(`${url}/memories/overview`, {
      headers: { 'x-development-user-id': USER }
    });
    assert.equal(summary.status, 200);
    assert.equal(overviewUserId, USER);

    const listed = await fetch(`${url}/memories?scope=USER&limit=10`, {
      headers: { 'x-development-user-id': USER }
    });
    assert.equal(listed.status, 200);
    assert.equal(listUserId, USER);
    assert.deepEqual(listOptions, { scope: 'USER', limit: '10' });
  });
});

test('restore route requires an empty body and uses authenticated owner context', async () => {
  let restoredUserId = '';
  const service: Partial<MemoryService> = {
    restoreMemory: async (userId) => {
      restoredUserId = userId;
      return { ...memory, status: 'ACTIVE' };
    }
  };

  await withServer(service, async (url) => {
    const headers = { 'content-type': 'application/json', 'x-development-user-id': USER };
    const invalid = await fetch(`${url}/memories/${MEMORY_ID}/restore`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ userId: '00000000-0000-4000-8000-000000000099' })
    });
    assert.equal(invalid.status, 400);
    assert.equal(restoredUserId, '');

    const restored = await fetch(`${url}/memories/${MEMORY_ID}/restore`, {
      method: 'POST',
      headers,
      body: '{}'
    });
    assert.equal(restored.status, 200);
    assert.equal(restoredUserId, USER);
  });
});
