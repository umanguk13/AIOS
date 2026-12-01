import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { createErrorMiddleware } from '../middleware/error.middleware.js';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';
import { createAuthenticationMiddleware } from '../middleware/authentication.middleware.js';
import { DevelopmentHeaderAuthenticationService } from '../services/authentication/authentication.service.js';
import type { Logger } from '../logging/logger.js';
import type { OrchestrateMessageInput, OrchestratorService, OrchestrateMessageResult } from '../services/orchestrator/orchestrator.service.js';
import { OrchestratorService as OrchestratorServiceImplementation } from '../services/orchestrator/orchestrator.service.js';
import { TaskUnderstandingService } from '../services/orchestrator/task-understanding.service.js';
import { createOrchestratorRouter } from './orchestrator.routes.js';
import type { AssistantChoice } from '../services/llm/llm.service.js';
import { AppError } from '../errors/app-error.js';

const USER = '00000000-0000-4000-8000-000000000001';
const CONVERSATION = '00000000-0000-4000-8000-000000000002';
const logger: Logger = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined };

async function withServer(service: Partial<OrchestratorService>, run: (url: string) => Promise<void>, choices: () => AssistantChoice[] = () => []): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(requestIdMiddleware);
  app.use(createAuthenticationMiddleware(new DevelopmentHeaderAuthenticationService(true, 'test')));
  app.use(createOrchestratorRouter(service as OrchestratorService, choices));
  app.use(createErrorMiddleware(logger));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('assistant options and NDJSON share an authenticated allowlist; errors do not leak internal details', async () => {
  const choice: AssistantChoice = { provider: 'test', model: 'test-model' };
  let calls = 0;
  await withServer({ orchestrate: async (input) => {
    calls++;
    assert.deepEqual(input.choice, choice);
    if (input.content === 'not-owned') throw AppError.notFound();
    input.onProgress?.('LOADING_CONTEXT');
    if (input.content === 'error') throw new Error('private detail');
    return { execution: { state: 'COMPLETED' } } as OrchestrateMessageResult;
  } }, async url => {
    const headers = { 'x-development-user-id': USER, 'content-type': 'application/json', accept: 'application/x-ndjson', 'x-request-id': 'stream-1' };
    assert.equal((await fetch(`${url}/ai/assistant-options`)).status, 401);
    const { data } = await (await fetch(`${url}/ai/assistant-options`, { headers })).json();
    assert.deepEqual(data, { choices: [choice], progressStreaming: true, tokenStreaming: false, cancellation: 'disconnect' });
    const post = (content: string, selection: unknown) => fetch(`${url}/ai/orchestrate`, {
      method: 'POST', headers, body: JSON.stringify({ conversationId: CONVERSATION, content, choice: selection })
    });
    for (const bad of [null, { ...choice, apiKey: 'forged' }, { provider: 'openai', model: 'any' }, { ...choice, model: 'other' }]) {
      assert.equal((await post('hello', bad)).status, 400);
    }
    assert.equal(calls, 0);
    const notOwned = await post('not-owned', choice);
    assert.equal(notOwned.status, 404);
    assert.match(notOwned.headers.get('content-type')!, /application\/json/);
    for (const content of ['hello', 'error']) {
      const response = await post(content, choice);
      assert.match(response.headers.get('content-type')!, /application\/x-ndjson/);
      const frames = (await response.text()).trim().split('\n').map(line => JSON.parse(line));
      assert.deepEqual(frames, [
        { type: 'stage', stage: 'LOADING_CONTEXT', requestId: 'stream-1' },
        content === 'hello' ? { type: 'result', data: { execution: { state: 'COMPLETED' } }, requestId: 'stream-1' }
          : { type: 'error', error: { code: 'INTERNAL_ERROR', message: 'Internal server error.' }, requestId: 'stream-1' }
      ]);
    }
  }, () => [choice]);
});

test('stage reaches the client before completion and disconnect aborts the originating execution', { timeout: 10000 }, async () => {
  let sawAbort!: () => void;
  const aborted = new Promise<void>(resolve => { sawAbort = resolve; });
  await withServer({ orchestrate: async input => {
    input.onProgress?.('EXECUTING_LLM');
    await new Promise<void>(resolve => input.signal!.addEventListener('abort', () => { sawAbort(); resolve(); }, { once: true }));
    throw new Error('aborted');
  } }, async url => {
    const controller = new AbortController();
    try {
      const response = await fetch(`${url}/ai/orchestrate`, {
        signal: controller.signal, method: 'POST',
        headers: { accept: 'application/x-ndjson', 'content-type': 'application/json', 'x-development-user-id': USER },
        body: JSON.stringify({ conversationId: CONVERSATION, content: 'hello' })
      });
      const { value } = await response.body!.getReader().read();
      assert.equal(JSON.parse(new TextDecoder().decode(value)).stage, 'EXECUTING_LLM');
    } finally { controller.abort(); }
    await aborted;
  });
});

test('orchestrator API derives identity and request correlation from trusted request context', async () => {
  let received: OrchestrateMessageInput | undefined;
  const service = {
    orchestrate: async (input: OrchestrateMessageInput): Promise<OrchestrateMessageResult> => {
      received = input;
      return {} as OrchestrateMessageResult;
    }
  };
  await withServer(service, async (url) => {
    const response = await fetch(`${url}/ai/orchestrate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-development-user-id': USER,
        'x-request-id': 'orchestrator-1',
        'idempotency-key': 'stable-key-1'
      },
      body: JSON.stringify({ conversationId: CONVERSATION, content: 'hello' })
    });
    assert.equal(response.status, 200);
    assert.equal(received?.userId, USER);
    assert.equal(received?.conversationId, CONVERSATION);
    assert.equal(received?.requestId, 'orchestrator-1');
    assert.equal(received?.idempotencyKey, 'stable-key-1');
    assert.equal(received?.content, 'hello');

    const continuation = await fetch(`${url}/ai/orchestrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER, 'idempotency-key': 'answer-1' },
      body: JSON.stringify({ conversationId: CONVERSATION, content: 'Explain Python', clarificationId: 'pending-1' })
    });
    assert.equal(continuation.status, 200);
    assert.equal(received?.clarificationId, 'pending-1');
    for (const clarificationId of [null, '', 1, {}, 'bad key']) {
      const invalid = await fetch(`${url}/ai/orchestrate`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
        body: JSON.stringify({ conversationId: CONVERSATION, content: 'answer', clarificationId })
      });
      assert.equal(invalid.status, 400);
    }

    const untrustedIdentity = await fetch(`${url}/ai/orchestrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
      body: JSON.stringify({ conversationId: CONVERSATION, content: 'hello', userId: USER })
    });
    assert.equal(untrustedIdentity.status, 400);

    const clientSelectedModel = await fetch(`${url}/ai/orchestrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
      body: JSON.stringify({
        conversationId: CONVERSATION,
        content: 'hello',
        capability: 'NEURAL_MODEL',
        modelId: 'test.classifier.v1'
      })
    });
    assert.equal(clientSelectedModel.status, 400);

    const clientSelectedTask = await fetch(`${url}/ai/orchestrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-development-user-id': USER },
      body: JSON.stringify({
        conversationId: CONVERSATION,
        content: 'hello',
        taskHint: 'ANOMALY_DETECTION'
      })
    });
    assert.equal(clientSelectedTask.status, 400);

    const unauthenticated = await fetch(`${url}/ai/orchestrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ conversationId: CONVERSATION, content: 'hello' })
    });
    assert.equal(unauthenticated.status, 401);
  });
});

test('authenticated orchestration returns a validated task understanding result', async () => {
  const now = '2026-01-01T00:00:00.000Z';
  const service = new OrchestratorServiceImplementation(
    {
      getConversation: async (userId, conversationId) => ({
        id: conversationId,
        userId,
        projectId: null,
        title: null,
        status: 'active',
        metadata: {},
        createdAt: now,
        updatedAt: now
      }),
      sendMessage: async (input) => ({
        conversation: {
          id: input.conversationId,
          userId: input.userId,
          projectId: null,
          title: null,
          status: 'active',
          metadata: {},
          createdAt: now,
          updatedAt: now
        },
        userMessage: {
          id: 'user-message',
          conversationId: input.conversationId,
          role: 'user',
          content: input.content,
          metadata: {},
          createdAt: now
        },
        assistantMessage: {
          id: 'assistant-message',
          conversationId: input.conversationId,
          role: 'assistant',
          content: 'Please attach the document for me to review.',
          metadata: {},
          createdAt: now
        }
      })
    },
    { getRelevantMemory: async () => [] },
    {
      timeoutMs: 1000,
      maxMemoryItems: 2,
      maxMemoryContextCharacters: 1000,
      maxMessageCharacters: 1000,
      contextMaxTokens: 4096,
      outputMaxTokens: 512,
      memoryMaxTokens: 1024,
      historyMaxTokens: 2048
    },
    undefined,
    undefined,
    undefined,
    undefined,
    new TaskUnderstandingService()
  );

  await withServer(service, async (url) => {
    const response = await fetch(`${url}/ai/orchestrate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-development-user-id': USER,
        'x-request-id': 'understanding-route-1'
      },
      body: JSON.stringify({ conversationId: CONVERSATION, content: 'Summarize report.pdf' })
    });

    assert.equal(response.status, 200);
    const result = await response.json() as { data: OrchestrateMessageResult };
    assert.equal(result.data.taskUnderstanding.schemaVersion, '1.0');
    assert.equal(result.data.taskUnderstanding.requestId, 'understanding-route-1');
    assert.equal(result.data.taskUnderstanding.intent, 'KNOWLEDGE');
    assert.equal(result.data.execution.requestId, 'understanding-route-1');
  });
});
