import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import express from 'express';
import type { ModelRegistry } from '../database/models/index.js';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';
import { createAuthenticationMiddleware } from '../middleware/authentication.middleware.js';
import { createErrorMiddleware } from '../middleware/error.middleware.js';
import { DevelopmentHeaderAuthenticationService } from '../services/authentication/authentication.service.js';
import { ManualTaskService } from '../services/tasks/manual-task.service.js';
import { createTaskRouter } from './task.routes.js';

test('manual task API refuses unauthenticated, forged and executable requests; only an owning pending record transitions', async () => {
  const userId = randomUUID();
  const id = randomUUID();
  let row: Record<string, unknown> | undefined;
  const matches = (where: Record<string, unknown>) => row && Object.entries(where).every(([k, v]) => row![k] === v);
  const service = new ManualTaskService({
    User: { findByPk: async (owner: string) => owner === userId ? { id: userId } : null },
    Task: {
      create: async (input: Record<string, unknown>) => {
        assert.equal(input.type, 'workspace_manual');
        return row = { id, ...input, createdAt: new Date(), updatedAt: new Date(), input: { private: true } };
      },
      findAll: async ({ where }: { where: Record<string, unknown> }) => {
        assert.deepEqual(where, { userId, type: 'workspace_manual' });
        return row ? [row] : [];
      },
      update: async (values: Record<string, unknown>, { where }: { where: Record<string, unknown> }) => {
        assert.equal(where.type, 'workspace_manual');
        assert.equal(where.status, 'pending');
        return matches(where) ? [1, [Object.assign(row!, values)]] : [0, []];
      },
      findOne: async ({ where }: { where: Record<string, unknown> }) => matches(where) ? row : null
    }
  } as unknown as ModelRegistry);
  const app = express();
  app.use(express.json(), requestIdMiddleware, createAuthenticationMiddleware(new DevelopmentHeaderAuthenticationService(true, 'test')));
  app.use(createTaskRouter(service), createErrorMiddleware({ info() {}, error() {}, warn() {}, debug() {} }));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const url = `http://127.0.0.1:${address.port}/tasks`;
    const request = (path: string, method: string, body: unknown, owner = userId) => fetch(url + path, {
      method, headers: { 'content-type': 'application/json', 'x-development-user-id': owner }, body: JSON.stringify(body)
    });
    assert.equal((await fetch(url)).status, 401);
    for (const key of ['userId', 'input', 'type', 'status']) {
      assert.equal((await request('', 'POST', { title: 'Draft', [key]: 'forged' })).status, 400);
    }
    assert.equal((await request('', 'POST', { title: 'Draft' })).status, 201);
    const list = await fetch(url, { headers: { 'x-development-user-id': userId } });
    const data = (await list.json()).data;
    assert.equal(data.items[0].id, id);
    assert.equal(data.nextCursor, null);
    assert.equal(data.items[0].input, undefined);
    assert.equal((await request('/' + id, 'PATCH', { status: 'completed' }, randomUUID())).status, 404);
    assert.equal((await request('/' + id, 'PATCH', { status: 'running' })).status, 400);
    assert.equal((await request('/' + id, 'PATCH', { status: 'completed' })).status, 200);
    assert.equal((await request('/' + id, 'PATCH', { status: 'completed' })).status, 200);
    assert.equal((await request('/' + id, 'PATCH', { status: 'cancelled' })).status, 409);
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
