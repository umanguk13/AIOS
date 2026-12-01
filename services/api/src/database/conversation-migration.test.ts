import test from 'node:test';
import assert from 'node:assert/strict';
import type { QueryInterface } from 'sequelize';
import migration from './migrations/20260930000001-conversation-engine.js';

test('conversation migration adds metadata, idempotency, and listing indexes with reversible operations', async () => {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const queryInterface = {
    addColumn: async (...args: unknown[]) => { calls.push({ method: 'addColumn', args }); },
    addIndex: async (...args: unknown[]) => { calls.push({ method: 'addIndex', args }); },
    removeIndex: async (...args: unknown[]) => { calls.push({ method: 'removeIndex', args }); },
    removeColumn: async (...args: unknown[]) => { calls.push({ method: 'removeColumn', args }); }
  } as unknown as QueryInterface;

  await migration.up(queryInterface);
  assert.equal(calls.filter((call) => call.method === 'addColumn').length, 2);
  const conversationIndex = calls.find((call) => call.method === 'addIndex' && (call.args[2] as { name?: string }).name === 'conversations_user_status_updated_id_idx');
  assert.deepEqual(conversationIndex?.args[1], ['user_id', 'status', 'updated_at', 'id']);
  const requestIndex = calls.find((call) => call.method === 'addIndex' && (call.args[2] as { name?: string }).name === 'messages_conversation_request_role_unique');
  assert.deepEqual(requestIndex?.args[1], ['conversation_id', 'request_id', 'role']);
  assert.equal((requestIndex?.args[2] as { unique: boolean }).unique, true);
  assert.ok((requestIndex?.args[2] as { where?: unknown }).where);

  calls.length = 0;
  await migration.down(queryInterface);
  assert.deepEqual(calls.map((call) => call.method), ['removeIndex', 'removeIndex', 'removeColumn', 'removeColumn']);
});