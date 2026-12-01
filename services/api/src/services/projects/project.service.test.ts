import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectStatus } from '../../database/models/project.model.js';
import type { ProjectRecord, ProjectRepositoryPort } from './project.repository.js';
import { ProjectService } from './project.service.js';

const USER = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const PROJECT = '00000000-0000-4000-8000-000000000003';
const NOW = new Date('2026-01-01T00:00:00.000Z');

function record(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: PROJECT, ownerId: USER, name: 'Research', description: null, status: 'active',
    createdAt: NOW, updatedAt: NOW, ...overrides
  };
}

function repository(overrides: Partial<ProjectRepositoryPort> = {}): ProjectRepositoryPort {
  return {
    userExists: async (userId) => userId === USER,
    listOwned: async () => [record()],
    create: async (values) => record(values),
    getOwned: async (userId) => userId === USER ? record() : null,
    updateOwned: async (userId, _projectId, values) => userId === USER ? record(values) : null,
    setOwnedStatus: async (userId, _projectId, status) => userId === USER ? record({ status }) : null,
    ...overrides
  };
}

function service(repo = repository()): ProjectService {
  return new ProjectService(repo);
}

test('lists only owner-scoped projects and applies validated filters', async () => {
  const listOwned = async (userId: string, status: ProjectStatus | undefined, limit: number) => {
    assert.equal(userId, USER);
    assert.equal(status, 'archived');
    assert.equal(limit, 5);
    return [record({ status: 'archived' })];
  };
  const result = await service(repository({ listOwned })).listProjects(USER, { status: 'archived', limit: '5' });
  assert.equal(result[0].status, 'archived');
  await assert.rejects(() => service().listProjects(USER, { ownerId: OTHER }));
  await assert.rejects(() => service().listProjects(USER, { limit: '101' }));
});

test('creates validated projects using authenticated owner rather than request identity', async () => {
  let created: { ownerId: string; name: string; description: string | null } | undefined;
  const repo = repository({ create: async (values) => { created = values; return record(values); } });
  const project = await service(repo).createProject(USER, { name: '  Research  ', description: ' Notes ' });
  assert.equal(created?.ownerId, USER);
  assert.equal(project.name, 'Research');
  assert.equal(project.description, 'Notes');
  await assert.rejects(() => service().createProject(USER, { name: 'Project', ownerId: OTHER }));
  await assert.rejects(() => service().createProject(USER, { name: '  ' }));
  await assert.rejects(() => service().createProject(OTHER, { name: 'Project' }));
});

test('hides projects not owned by the authenticated user', async () => {
  await assert.rejects(
    () => service().getProject(OTHER, PROJECT),
    (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 404 && error.code === 'PROJECT_NOT_FOUND'
  );
  await assert.rejects(() => service().getProject(USER, 'invalid'));
});

test('updates active projects but rejects updates to archived projects', async () => {
  const updated = await service().updateProject(USER, PROJECT, { name: 'New name' });
  assert.equal(updated.name, 'New name');
  const archivedRepo = repository({
    updateOwned: async () => null,
    getOwned: async () => record({ status: 'archived' })
  });
  await assert.rejects(
    () => service(archivedRepo).updateProject(USER, PROJECT, { description: 'changed' }),
    (error: Error & { statusCode?: number; code?: string }) => error.statusCode === 409 && error.code === 'PROJECT_ARCHIVED'
  );
  await assert.rejects(() => service().updateProject(USER, PROJECT, { status: 'archived' }));
});

test('archives and restores without deleting project records', async () => {
  const archived = await service().setProjectStatus(USER, PROJECT, 'archived');
  const restored = await service().setProjectStatus(USER, PROJECT, 'active');
  assert.equal(archived.status, 'archived');
  assert.equal(restored.status, 'active');
});
