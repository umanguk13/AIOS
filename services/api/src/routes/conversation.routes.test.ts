import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer, type Server } from 'node:http';
import { createErrorMiddleware } from '../middleware/error.middleware.js';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';
import { createAuthenticationMiddleware } from '../middleware/authentication.middleware.js';
import { DevelopmentHeaderAuthenticationService } from '../services/authentication/authentication.service.js';
import type { AuthenticationService } from '../services/authentication/authentication.types.js';
import type { Logger } from '../logging/logger.js';
import type { ConversationService } from '../services/conversations/conversation.service.js';
import { createConfiguredConversationService } from '../services/conversations/conversation.factory.js';
import { loadEnv } from '../config/env.js';
import { createConversationRouter } from './conversation.routes.js';

const USER = '00000000-0000-4000-8000-000000000001';
const conversation = {
  id: 'conversation-1', userId: USER, projectId: null, title: null, status: 'active' as const, metadata: {},
  createdAt: '2026-09-30T00:00:00.000Z', updatedAt: '2026-09-30T00:00:00.000Z'
};
const loggedErrors: string[] = [];
const logger: Logger = {
  debug: () => undefined, info: () => undefined, warn: () => undefined,
  error: (_message, fields) => { loggedErrors.push(String(fields?.error)); }
};

async function withServer(service: Partial<ConversationService>, run: (url: string) => Promise<void>, authentication: AuthenticationService = new DevelopmentHeaderAuthenticationService(true, 'test')): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(requestIdMiddleware);
  app.use(createAuthenticationMiddleware(authentication));
  app.use(createConversationRouter(service as ConversationService));
  app.use(createErrorMiddleware(logger));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('conversation API derives user identity from request context and rejects client identity/role/prompt/provider fields', async () => {
  let createdUserId: string | undefined;
  let sent: Record<string, unknown> | undefined;
  const fakeService = {
    createConversation: async (value: { userId: string }) => { createdUserId = value.userId; return conversation; },
    sendMessage: async (value: { userId: string; conversationId: string; requestId: string; content: string }) => { sent = value; return { conversation, userMessage: { id: 'u', conversationId: conversation.id, role: 'user' as const, content: 'hello', metadata: {}, createdAt: conversation.createdAt }, assistantMessage: { id: 'a', conversationId: conversation.id, role: 'assistant' as const, content: 'reply', metadata: {}, createdAt: conversation.updatedAt } }; }
  };
  await withServer(fakeService, async (url) => {
    const created = await fetch(`${url}/conversations`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-development-user-id': USER }, body: JSON.stringify({ title: 'test' })
    });
    assert.equal(created.status, 201);
    assert.equal(createdUserId, USER);

    const sentResponse = await fetch(`${url}/conversations/${conversation.id}/messages`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-development-user-id': USER, 'x-request-id': 'message-request-1' }, body: JSON.stringify({ content: 'hello' })
    });
    assert.equal(sentResponse.status, 200);
    assert.equal(sent?.userId, USER);
    assert.equal(sent?.requestId, 'message-request-1');

    for (const body of [
      { content: 'hello', userId: USER },
      { content: 'hello', role: 'assistant' },
      { content: 'hello', role: 'system' },
      { content: 'hello', promptId: 'untrusted.prompt' },
      { content: 'hello', provider: 'openai' },
      { content: 'hello', model: 'untrusted-model' }
    ]) {
      const response = await fetch(`${url}/conversations/${conversation.id}/messages`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-development-user-id': USER }, body: JSON.stringify(body)
      });
      assert.equal(response.status, 400);
    }

    const noIdentity = await fetch(`${url}/conversations/${conversation.id}/messages`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: 'hello' })
    });
    assert.equal(noIdentity.status, 401);
  });
});

test('conversation API rejects invalid user context and unknown content fields', async () => {
  const fakeService = { createConversation: async () => conversation };
  await withServer(fakeService, async (url) => {
    const invalidUser = await fetch(`${url}/conversations`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-development-user-id': 'not-a-uuid' }, body: JSON.stringify({})
    });
    assert.equal(invalidUser.status, 401);

    const extraField = await fetch(`${url}/conversations`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-development-user-id': USER }, body: JSON.stringify({ metadata: {}, role: 'assistant' })
    });
    assert.equal(extraField.status, 400);
  });
});

test('conversation API exposes bounded list/history, metadata update, and archive operations', async () => {
  const calls: string[] = [];
  const fakeService = {
    listConversations: async (_userId: string, options: { limit?: number }) => { calls.push(`list:${options.limit}`); return { items: [conversation], nextCursor: null }; },
    getConversationMessages: async (_userId: string, _id: string, options: { limit?: number }) => { calls.push(`messages:${options.limit}`); return { items: [], nextCursor: null }; },
    updateConversation: async (_userId: string, _id: string, input: { title?: string }) => { calls.push(`update:${input.title}`); return { ...conversation, title: input.title ?? null }; },
    archiveConversation: async () => { calls.push('archive'); return { ...conversation, status: 'archived' as const }; }
  };
  await withServer(fakeService, async (url) => {
    const list = await fetch(`${url}/conversations?limit=3`, { headers: { 'x-development-user-id': USER } });
    assert.equal(list.status, 200);
    const listBody = await list.json() as { data: { items: unknown[]; nextCursor: string | null } };
    assert.equal(listBody.data.items.length, 1);

    const history = await fetch(`${url}/conversations/conversation-1/messages?limit=4`, { headers: { 'x-development-user-id': USER } });
    assert.equal(history.status, 200);
    const update = await fetch(`${url}/conversations/conversation-1`, {
      method: 'PATCH', headers: { 'content-type': 'application/json', 'x-development-user-id': USER }, body: JSON.stringify({ title: 'renamed' })
    });
    assert.equal(update.status, 200);
    const archive = await fetch(`${url}/conversations/conversation-1/archive`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-development-user-id': USER }, body: '{}'
    });
    assert.equal(archive.status, 200);
    assert.deepEqual(calls, ['list:3', 'messages:4', 'update:renamed', 'archive']);
  });
});

test('production authentication ignores the development identity header', async () => {
  const fakeService = { createConversation: async () => conversation };
  await withServer(fakeService, async (url) => {
    const response = await fetch(`${url}/conversations`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-development-user-id': USER }, body: JSON.stringify({})
    });

    assert.equal(response.status, 401);
  }, new DevelopmentHeaderAuthenticationService(true, 'production'));
});

test('title search and message feedback reject invalid HTTP inputs without persistence', async () => {
  await withServer(createConfiguredConversationService(loadEnv()), async (url) => {
    const headers = { 'content-type': 'application/json', 'x-development-user-id': USER };
    for (const query of ['q=', 'q=%20', 'q=%00', `q=${'x'.repeat(301)}`, 'q=x&q=y']) {
      assert.equal((await fetch(`${url}/conversations?${query}`, { headers })).status, 400);
    }
    const feedback = `${url}/conversations/${USER}/messages/${USER}/feedback`;
    for (const payload of [{}, { rating: true }, { rating: 'up' }, { rating: null, metadata: {} }]) {
      assert.equal((await fetch(feedback, { method: 'PUT', headers, body: JSON.stringify(payload) })).status, 400);
    }
    assert.equal((await fetch(feedback, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"rating":null}'
    })).status, 401);
  });
});
