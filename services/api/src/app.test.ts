import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';

import { createApp } from './app.js';
import { loadEnv } from './config/env.js';

function configureTestEnvironment(): void {
  process.env.NODE_ENV = 'test';
  process.env.DB_HOST = 'localhost';
  process.env.DB_PORT = '5432';
  process.env.DB_NAME = 'aios';
  process.env.DB_TEST_NAME = 'aios_test';
  process.env.DB_USER = 'aios';
  process.env.DB_PASSWORD = 'aios';
  process.env.REDIS_ENABLED = 'false';
  process.env.REDIS_REQUIRED = 'false';
  process.env.DB_LOGGING = 'false';
  process.env.DEV_AUTH_ENABLED = 'true';
}

async function listenApp(): Promise<{ server: Server; url: string }> {
  configureTestEnvironment();
  const server = createServer(createApp(loadEnv()));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('Test server did not bind.');
  return { server, url: `http://127.0.0.1:${address.port}` };
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

test('app can be imported and liveness returns the standard envelope', async () => {
  const { server, url } = await listenApp();
  try {
    const response = await fetch(`${url}/health/live`);
    const body = await response.json() as { success: boolean; data: { status: string }; requestId: string };

    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'ok');
    assert.match(body.requestId, /^[0-9a-f-]{36}$/);
    assert.equal(response.headers.get('x-request-id'), body.requestId);
  } finally {
    await closeServer(server);
  }
});

test('workspace browsing requires identity; provider metadata describes adapters without credentials or readiness claims', async () => {
  const { server, url } = await listenApp();
  try {
    for (const path of ['tasks', 'knowledge/sources', 'knowledge/documents', 'ai/providers']) {
      assert.equal((await fetch(`${url}/api/v1/${path}`)).status, 401);
    }
    const result = await fetch(`${url}/api/v1/ai/providers`, {
      headers: { 'x-development-user-id': '00000000-0000-4000-8000-000000000001' }
    });
    assert.equal(result.status, 200);
    const body = await result.json() as { data: { items: { id: string; capabilities: string[]; health: string }[] } };
    assert.deepEqual(body.data.items.map(i => i.id).sort(), ['anthropic', 'openai', 'test']);
    for (const item of body.data.items) {
      assert.deepEqual(Object.keys(item).sort(), ['capabilities', 'health', 'id', 'isDefault']);
      assert.ok(item.capabilities.includes('chat'));
      assert.equal(item.health, 'not_checked');
    }
  } finally { await closeServer(server); }
});

test('valid request IDs are propagated and unknown routes return a safe 404', async () => {
  const { server, url } = await listenApp();
  try {
    const requestId = 'client-request-123';
    const response = await fetch(`${url}/api/v1/does-not-exist`, {
      headers: { 'X-Request-ID': requestId }
    });
    const body = await response.json() as { success: boolean; error: { code: string }; requestId: string };

    assert.equal(response.status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.equal(body.requestId, requestId);
    assert.equal(response.headers.get('x-request-id'), requestId);
  } finally {
    await closeServer(server);
  }
});
