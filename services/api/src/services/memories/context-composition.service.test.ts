import test from 'node:test';
import assert from 'node:assert/strict';
import type { MemoryResponse } from './memory.types.js';
import { ContextCompositionService, type MemoryContextGroup } from './context-composition.service.js';

const userMemory: MemoryResponse = {
  id: '00000000-0000-4000-8000-000000000001',
  userId: '00000000-0000-4000-8000-000000000009',
  projectId: null,
  conversationId: null,
  scope: 'USER',
  type: 'USER_PREFERENCE',
  key: 'preferred_language',
  value: 'TypeScript',
  description: 'Uses TypeScript.',
  status: 'ACTIVE',
  source: 'USER_EXPLICIT',
  confidence: 1,
  importance: 0.8,
  metadata: {},
  expiresAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z'
};

const projectMemory: MemoryResponse = {
  ...userMemory,
  id: '00000000-0000-4000-8000-000000000002',
  projectId: '00000000-0000-4000-8000-000000000003',
  scope: 'PROJECT',
  type: 'PROJECT_FACT',
  key: 'project_stack',
  value: 'Angular',
  source: 'IMPORTED'
};

const conversationMemory: MemoryResponse = {
  ...userMemory,
  id: '00000000-0000-4000-8000-000000000004',
  conversationId: '00000000-0000-4000-8000-000000000005',
  scope: 'CONVERSATION',
  key: 'current_goal',
  value: 'Review the prototype.'
};

const limits = { maxItems: 10, maxCharacters: 4000, maxTokens: 4000 };

test('composes memory scopes separately and preserves provenance without exposing internal IDs', () => {
  const groups: MemoryContextGroup[] = [
    { scope: 'CONVERSATION', state: 'AVAILABLE', items: [conversationMemory] },
    { scope: 'PROJECT', state: 'AVAILABLE', items: [projectMemory] },
    { scope: 'USER', state: 'AVAILABLE', items: [userMemory] }
  ];

  const result = new ContextCompositionService().compose(groups, {
    state: 'AVAILABLE',
    project: {
      id: 'private-project-id',
      name: 'Prototype',
      description: 'An active project.',
      status: 'active',
      updatedAt: '2026-01-03T00:00:00.000Z'
    }
  }, limits);

  assert.deepEqual(result.sources.map((source) => source.type), [
    'USER_MEMORIES', 'PROJECT_MEMORIES', 'CONVERSATION_MEMORIES',
    'PROJECT_CONTEXT', 'CONVERSATION_HISTORY', 'KNOWLEDGE'
  ]);
  assert.deepEqual(result.sources[0], { type: 'USER_MEMORIES', scope: 'USER', state: 'AVAILABLE', items: [userMemory] });
  assert.equal(result.sources.find((source) => source.type === 'PROJECT_CONTEXT')?.state, 'AVAILABLE');
  assert.equal(result.sources.find((source) => source.type === 'CONVERSATION_HISTORY')?.state, 'DELEGATED');
  assert.equal(result.sources.find((source) => source.type === 'KNOWLEDGE')?.state, 'UNAVAILABLE');
  assert.equal(result.memoryCount, 3);
  assert.match(result.systemContext, /userMemories/);
  assert.match(result.systemContext, /projectMemories/);
  assert.match(result.systemContext, /conversationMemories/);
  assert.match(result.systemContext, /USER_EXPLICIT/);
  assert.match(result.systemContext, /IMPORTED/);
  assert.match(result.systemContext, /Prototype/);
  assert.doesNotMatch(result.systemContext, /private-project-id/);
  assert.doesNotMatch(result.systemContext, new RegExp(userMemory.id));
});

test('applies deterministic scope order and bounded item counts', () => {
  const groups: MemoryContextGroup[] = [
    { scope: 'CONVERSATION', state: 'AVAILABLE', items: [conversationMemory] },
    { scope: 'PROJECT', state: 'AVAILABLE', items: [projectMemory] },
    { scope: 'USER', state: 'AVAILABLE', items: [userMemory] }
  ];

  const result = new ContextCompositionService().compose(groups, { state: 'NOT_REQUESTED' }, {
    ...limits,
    maxItems: 2
  });

  assert.equal(result.memoryCount, 2);
  assert.equal(result.memoryReduced, true);
  assert.deepEqual(result.sources[0].type === 'USER_MEMORIES' ? result.sources[0].items.map((item) => item.id) : [], [userMemory.id]);
  assert.deepEqual(result.sources[1].type === 'PROJECT_MEMORIES' ? result.sources[1].items.map((item) => item.id) : [], [projectMemory.id]);
  assert.deepEqual(result.sources[2].type === 'CONVERSATION_MEMORIES' ? result.sources[2].items : [], []);
});

test('marks unavailable memory and project sources explicitly without inventing entries', () => {
  const result = new ContextCompositionService().compose([
    { scope: 'USER', state: 'UNAVAILABLE', items: [] },
    { scope: 'CONVERSATION', state: 'AVAILABLE', items: [] }
  ], { state: 'UNAVAILABLE' }, limits);

  assert.equal(result.sources.find((source) => source.type === 'USER_MEMORIES')?.state, 'UNAVAILABLE');
  assert.equal(result.sources.find((source) => source.type === 'PROJECT_CONTEXT')?.state, 'UNAVAILABLE');
  assert.equal(result.memoryCount, 0);
  assert.match(result.systemContext, /Memory context unavailable for scopes: user/);
  assert.match(result.systemContext, /Project context is unavailable/);
  assert.match(result.systemContext, /Knowledge retrieval is unavailable/);
});

test('omits oversized memory context instead of exceeding configured limits', () => {
  const largeMemory = { ...userMemory, value: 'x'.repeat(1000) };
  const result = new ContextCompositionService().compose([
    { scope: 'USER', state: 'AVAILABLE', items: [largeMemory] }
  ], { state: 'NOT_REQUESTED' }, { maxItems: 5, maxCharacters: 128, maxTokens: 128 });

  assert.equal(result.systemContext, '');
  assert.equal(result.memoryCount, 0);
  assert.equal(result.memoryReduced, true);
});

test('omits oversized project context and reports the reason within the configured budget', () => {
  const result = new ContextCompositionService().compose([], {
    state: 'AVAILABLE',
    project: {
      id: 'private-project-id',
      name: 'Large project',
      description: 'x'.repeat(1000),
      status: 'active',
      updatedAt: '2026-01-03T00:00:00.000Z'
    }
  }, { maxItems: 5, maxCharacters: 512, maxTokens: 512 });

  assert.equal(result.sources.find((source) => source.type === 'PROJECT_CONTEXT')?.state, 'OMITTED_LIMIT');
  assert.ok(result.systemContext.length <= 512);
  assert.match(result.systemContext, /omitted because it exceeds the configured context budget/);
  assert.doesNotMatch(result.systemContext, /x{100}/);
});

test('rejects duplicate memory scope groups', () => {
  assert.throws(() => new ContextCompositionService().compose([
    { scope: 'USER', state: 'AVAILABLE', items: [] },
    { scope: 'USER', state: 'AVAILABLE', items: [] }
  ], { state: 'NOT_REQUESTED' }, limits), /Duplicate memory context scope/);
});
