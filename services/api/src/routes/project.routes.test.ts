import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { createAuthenticationMiddleware } from '../middleware/authentication.middleware.js';
import { createErrorMiddleware } from '../middleware/error.middleware.js';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';
import type { Logger } from '../logging/logger.js';
import { DevelopmentHeaderAuthenticationService } from '../services/authentication/authentication.service.js';
import type { ProjectRecord, ProjectRepositoryPort } from '../services/projects/project.repository.js';
import { ProjectService } from '../services/projects/project.service.js';
import { createProjectRouter } from './project.routes.js';

const USER = '00000000-0000-4000-8000-000000000001';
const project = {
  id: '00000000-0000-4000-8000-000000000002',
  ownerId: USER,
  name: 'Research',
  description: null,
  status: 'active' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
};
const logger: Logger = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined };

async function withServer(service: Partial<ProjectService>, run: (url: string) => Promise<void>): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(requestIdMiddleware);
  app.use(createAuthenticationMiddleware(new DevelopmentHeaderAuthenticationService(true, 'test')));
  app.use(createProjectRouter(service as ProjectService));
  app.use(createErrorMiddleware(logger));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('project routes derive owner from authenticated context and reject client-selected ownership', async () => {
  let createdOwner: string | undefined;
  const record: ProjectRecord = {
    ...project,
    createdAt: new Date(project.createdAt),
    updatedAt: new Date(project.updatedAt)
  };
  const repository: ProjectRepositoryPort = {
    userExists: async (userId) => userId === USER,
    listOwned: async (userId) => { assert.equal(userId, USER); return [record]; },
    create: async (values) => { createdOwner = values.ownerId; return { ...record, ...values }; },
    getOwned: async (userId) => userId === USER ? record : null,
    updateOwned: async () => record,
    setOwnedStatus: async (_userId, _projectId, status) => ({ ...record, status })
  };
  const service = new ProjectService(repository);
  await withServer(service, async (url) => {
    const list = await fetch(`${url}/projects?limit=10`, { headers: { 'x-development-user-id': USER } });
    assert.equal(list.status, 200);
    const listBody = await list.json() as { data: unknown[] };
    assert.equal(listBody.data.length, 1);

    const created = await fetch(`${url}/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
      body: JSON.stringify({ name: 'Research' })
    });
    assert.equal(created.status, 201);
    assert.equal(createdOwner, USER);

    const forgedOwner = await fetch(`${url}/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
      body: JSON.stringify({ name: 'Research', ownerId: USER })
    });
    assert.equal(forgedOwner.status, 400);

    const unauthenticated = await fetch(`${url}/projects`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(unauthenticated.status, 401);
  });
});

test('project archive and restore routes require empty bodies and use fixed state transitions', async () => {
  const states: string[] = [];
  const service = {
    setProjectStatus: async (_userId: string, _projectId: string, status: 'active' | 'archived') => {
      states.push(status);
      return { ...project, status };
    }
  };
  await withServer(service, async (url) => {
    const invalid = await fetch(`${url}/projects/${project.id}/archive`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
      body: JSON.stringify({ status: 'active' })
    });
    assert.equal(invalid.status, 400);

    const archive = await fetch(`${url}/projects/${project.id}/archive`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
      body: '{}'
    });
    assert.equal(archive.status, 200);
    const restore = await fetch(`${url}/projects/${project.id}/restore`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
      body: '{}'
    });
    assert.equal(restore.status, 200);
    assert.deepEqual(states, ['archived', 'active']);
  });
});
