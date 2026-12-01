import test from 'node:test';
import assert from 'node:assert/strict';
import { ConversationRepository, metadataWithFeedback } from './conversation.repository.js';
import type { ModelRegistry } from '../../database/models/index.js';

test('replacing and clearing feedback retains other assistant metadata without modifying the loaded snapshot', () => {
  const original = { clarification: { id: 'pending' }, provider: 'local' };
  const positive = metadataWithFeedback(original, 'helpful');
  const negative = metadataWithFeedback(positive, 'unhelpful');
  assert.deepEqual(positive, { ...original, feedback: 'helpful' });
  assert.deepEqual(negative, { ...original, feedback: 'unhelpful' });
  assert.deepEqual(metadataWithFeedback(negative, null), original);
  assert.deepEqual(metadataWithFeedback(original, null), original);
  assert.ok(!Object.hasOwn(original, 'feedback'));
});

function mockRepository(latest: { id: string; createdAt: Date; metadata: Record<string, unknown> } | null = null) {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const transactionContext = { id: 'transaction' };
  const models = {
    User: { findByPk: async (...args: unknown[]) => { calls.push({ method: 'user.findByPk', args }); return { id: 'user-1' }; } },
    Project: { findOne: async (...args: unknown[]) => { calls.push({ method: 'project.findOne', args }); return { id: 'project-1' }; } },
    Conversation: {
      create: async (...args: unknown[]) => { calls.push({ method: 'conversation.create', args }); return { id: 'conversation-1' }; },
      findOne: async (...args: unknown[]) => { calls.push({ method: 'conversation.findOne', args }); return { id: 'conversation-1', status: 'active' }; },
      findAll: async (...args: unknown[]) => { calls.push({ method: 'conversation.findAll', args }); return []; },
      update: async (...args: unknown[]) => { calls.push({ method: 'conversation.update', args }); return [1]; }
    },
    Message: {
      findOne: async (...args: unknown[]) => { calls.push({ method: 'message.findOne', args }); return latest; },
      findAll: async (...args: unknown[]) => { calls.push({ method: 'message.findAll', args }); return []; },
      create: async (...args: unknown[]) => { calls.push({ method: 'message.create', args }); return { id: 'message-1' }; }
    },
    sequelize: {
      transaction: async <T>(callback: (transaction: { id: string }) => Promise<T>) => {
        calls.push({ method: 'transaction.begin', args: [] });
        const value = await callback(transactionContext);
        calls.push({ method: 'transaction.commit', args: [] });
        return value;
      }
    }
  };
  return { calls, repository: new ConversationRepository(models as unknown as ModelRegistry) };
}

test('repository scopes conversation and project reads by owner', async () => {
  const { calls, repository } = mockRepository();
  await repository.findOwnedConversation('user-1', 'conversation-1');
  await repository.projectOwnedBy('project-1', 'user-1');
  assert.deepEqual(calls.find((call) => call.method === 'conversation.findOne')?.args[0], { where: { id: 'conversation-1', userId: 'user-1' } });
  assert.deepEqual(calls.find((call) => call.method === 'project.findOne')?.args[0], { where: { id: 'project-1', ownerId: 'user-1' }, attributes: ['id'] });
});

test('conversation listing and message history use bounded deterministic database ordering', async () => {
  const { calls, repository } = mockRepository();
  await repository.listConversations('user-1', { status: 'active' }, undefined, 11);
  await repository.listMessages('conversation-1', undefined, 21);
  const conversationOptions = calls.find((call) => call.method === 'conversation.findAll')?.args[0] as { limit: number; order: unknown };
  const messageOptions = calls.find((call) => call.method === 'message.findAll')?.args[0] as { limit: number; order: unknown };
  assert.equal(conversationOptions.limit, 11);
  assert.deepEqual(conversationOptions.order, [['updatedAt', 'DESC'], ['createdAt', 'DESC'], ['id', 'DESC']]);
  assert.equal(messageOptions.limit, 21);
  assert.deepEqual(messageOptions.order, [['createdAt', 'DESC'], ['id', 'DESC']]);
});

test('message persistence wraps only the database writes in a short transaction', async () => {
  const { calls, repository } = mockRepository();
  await repository.createMessage({ conversationId: 'conversation-1', userId: 'user-1', requestId: 'r1', role: 'user', content: 'hello', metadata: {} });
  assert.deepEqual(calls.map((call) => call.method), ['transaction.begin', 'conversation.findOne', 'message.findOne', 'message.create', 'conversation.update', 'transaction.commit']);
  assert.deepEqual(calls[1].args[0], { where: { id: 'conversation-1', userId: 'user-1' }, transaction: { id: 'transaction' }, lock: 'UPDATE' });
  assert.equal((calls[3].args[1] as { transaction: { id: string } }).transaction.id, 'transaction');
  assert.equal((calls[4].args[1] as { transaction: { id: string } }).transaction.id, 'transaction');
});

test('clarification consumption locks the owner row, checks expiry, and preserves monotonic turn ordering', async () => {
  const latest = {
    id: 'pending', createdAt: new Date('2090-01-01T00:00:00Z'),
    metadata: { clarification: { schemaVersion: '1.0', id: 'pending-key', questions: ['Which language?'], expiresAt: '2099-01-01T00:00:00Z' } }
  };
  const { calls, repository } = mockRepository(latest);
  await assert.rejects(repository.createMessage({
    conversationId: 'conversation-1', userId: 'user-1', requestId: 'unlinked',
    role: 'user', content: 'Python', metadata: {}
  }), (error: { code?: string }) => error.code === 'CONVERSATION_INVALID');
  await repository.createMessage({
    conversationId: 'conversation-1', userId: 'user-1', requestId: 'answer',
    role: 'user', content: 'Python', metadata: {}, expectedLatestMessageId: 'pending'
  });
  const values = calls.find((call) => call.method === 'message.create')!.args[0] as { createdAt: Date; expectedLatestMessageId?: string };
  assert.equal(values.createdAt.getTime(), latest.createdAt.getTime() + 1);
  assert.equal(values.expectedLatestMessageId, undefined);
  latest.metadata.clarification.expiresAt = '2000-01-01T00:00:00Z';
  await assert.rejects(repository.createMessage({
    conversationId: 'conversation-1', userId: 'user-1', requestId: 'expired',
    role: 'user', content: 'Python', metadata: {}, expectedLatestMessageId: 'pending'
  }), (error: { code?: string }) => error.code === 'CONVERSATION_INVALID');
  assert.equal(calls.filter((call) => call.method === 'message.create').length, 1);
});

test('clarification consumption rejects a stale latest-message expectation before writing', async () => {
  const { calls, repository } = mockRepository();
  await assert.rejects(repository.createMessage({
    conversationId: 'conversation-1', userId: 'user-1', requestId: 'answer',
    role: 'user', content: 'answer', metadata: {}, expectedLatestMessageId: 'pending'
  }), (error: { code?: string }) => error.code === 'CONVERSATION_INVALID');
  assert.equal(calls.some((call) => call.method === 'message.create'), false);
});
