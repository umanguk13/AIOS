import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { Op, QueryTypes } from 'sequelize';
import { loadEnv } from '../../config/env.js';
import { initializeDatabase, closeDatabase, getDatabaseModels, getDatabaseConfig } from '../../database/sequelize.js';
import { createApp } from '../../app.js';
import { ConversationRepository } from './conversation.repository.js';
import { ConversationService } from './conversation.service.js';
import { ConversationError } from './conversation.errors.js';
import { createConfiguredPromptManager } from '../prompts/prompt.factory.js';
import { createConfiguredLLMService } from '../llm/llm.factory.js';
import { LLMProviderRegistry } from '../llm/llm.registry.js';
import { LLMService } from '../llm/llm.service.js';
import { DeterministicTestLLMProvider, type TestProviderFailure } from '../llm/providers/test.provider.js';
import type { LLMRequest, LLMResponse } from '../llm/llm.types.js';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';

test('PostgreSQL conversation API persists, authorizes, archives, and rolls back through Sequelize', { skip: !enabled }, async () => {
  process.env.NODE_ENV = 'test';
  process.env.DEV_AUTH_ENABLED = 'true';
  const loaded = loadEnv();
  const config = {
    ...loaded,
    backend: {
      ...loaded.backend,
      llmDefaultProvider: 'test',
      llmDefaultModel: 'test-model',
      llmPrimaryProvider: 'test',
      llmFallbackEnabled: false,
      redisEnabled: false,
      redisRequired: false,
      aiEngineEnabled: false,
      developmentAuthEnabled: true
    }
  };
  assert.notEqual(config.backend.llmDefaultProvider, '');
  assert.notEqual(process.env.DB_NAME, getDatabaseConfig('test').database);
  const sequelize = await initializeDatabase('test');
  const models = getDatabaseModels();
  const suffix = randomUUID();
  const users: string[] = [];
  const projects: string[] = [];
  const conversations: string[] = [];
  const memories: string[] = [];
  let server: ReturnType<typeof createServer> | undefined;

  try {
    const roleInfo = await sequelize.query<{ username: string; is_superuser: boolean; can_create_db: boolean }>(
      'SELECT current_user AS username, rolsuper AS is_superuser, rolcreatedb AS can_create_db FROM pg_roles WHERE rolname = current_user',
      { type: QueryTypes.SELECT }
    );
    const role = roleInfo[0];
    assert.ok(role);
    const expectedRole = getDatabaseConfig('test').username;
    const isPostgresAdmin = expectedRole === 'postgres';
    assert.equal(role.username, expectedRole);
    assert.equal(role.is_superuser, isPostgresAdmin);
    assert.equal(role.can_create_db, isPostgresAdmin);
    const databaseOwner = await sequelize.query<{ owner: string }>(
      'SELECT pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname = current_database()',
      { type: QueryTypes.SELECT }
    );
    if (!isPostgresAdmin) assert.equal(databaseOwner[0]?.owner, 'aios');
    const probe = await sequelize.query<{ probe: number; database: string; username: string }>(
      'SELECT 1 AS probe, current_database() AS database, current_user AS username', { type: QueryTypes.SELECT }
    );
    const probeRow = probe[0];
    assert.ok(probeRow);
    assert.equal(probeRow.probe, 1);
    assert.equal(probeRow.database, 'aios_test');
    assert.equal(probeRow.username, expectedRole);

    const userA = await models.User.create({ email: `v3-a-${suffix}@example.test`, displayName: 'V3 User A' });
    users.push(userA.id);
    const userB = await models.User.create({ email: `v3-b-${suffix}@example.test`, displayName: 'V3 User B' });
    users.push(userB.id);
    const projectA = await models.Project.create({ ownerId: userA.id, name: `V3 project A ${suffix}` });
    projects.push(projectA.id);
    const projectB = await models.Project.create({ ownerId: userB.id, name: `V3 project B ${suffix}` });
    projects.push(projectB.id);

    const promptManager = createConfiguredPromptManager(config);
    const llmService = createConfiguredLLMService(config, promptManager);
    let providerCalls = 0;
    const generatedRequests: LLMRequest[] = [];
    const originalGenerate = llmService.generate.bind(llmService);
    llmService.generate = async (request) => {
      providerCalls += 1;
      generatedRequests.push(request);
      return originalGenerate(request);
    };
    const app = createApp(config, { promptManager, llmService });
    server = createServer(app);
    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject);
      server?.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('API test server did not bind.');
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const callApi = (path: string, userId: string, init: RequestInit = {}) => fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        'x-development-user-id': userId,
        ...(init.headers ?? {})
      }
    });
    const readBody = async <T>(response: Response): Promise<T> => {
      const envelope = await response.json() as { data: T; error?: { code: string } };
      if (!response.ok) throw new Error(`Unexpected API status ${response.status}: ${envelope.error?.code ?? 'unknown'}`);
      return envelope.data;
    };

    const live = await fetch(`${baseUrl}/health/live`);
    assert.equal(live.status, 200);
    const ready = await fetch(`${baseUrl}/health/ready`);
    assert.equal(ready.status, 200);

    const createdResponse = await callApi('/api/v1/conversations', userA.id, {
      method: 'POST', body: JSON.stringify({ projectId: projectA.id, title: `V3 conversation ${suffix}`, metadata: { run: '017r-v3' } })
    });
    assert.equal(createdResponse.status, 201);
    const created = await readBody<{ id: string; status: string; projectId: string }>(createdResponse);
    conversations.push(created.id);
    assert.equal(created.status, 'active');
    assert.equal(created.projectId, projectA.id);

    const retrieved = await readBody<{ id: string }>(await callApi(`/api/v1/conversations/${created.id}`, userA.id));
    assert.equal(retrieved.id, created.id);
    const listed = await readBody<{ items: Array<{ id: string }> }>(await callApi('/api/v1/conversations?limit=10', userA.id));
    assert.ok(listed.items.some((item) => item.id === created.id));
    const updated = await readBody<{ title: string }>(await callApi(`/api/v1/conversations/${created.id}`, userA.id, {
      method: 'PATCH', body: JSON.stringify({ title: `Updated %_\\ ${suffix}` })
    }));
    assert.equal(updated.title, `Updated %_\\ ${suffix}`);
    const searchPath = `/api/v1/conversations?q=${encodeURIComponent(`TED %_\\ ${suffix}`)}`;
    const search = (path: string, owner: string) => callApi(path, owner).then(readBody<{ items: { id: string }[]; nextCursor: string | null }>);
    assert.deepEqual((await search(searchPath, userA.id)).items.map(row => row.id), [created.id]);
    assert.deepEqual((await search(searchPath, userB.id)).items, []);
    assert.deepEqual((await search(`/api/v1/conversations?q=${encodeURIComponent(`Updated%${suffix}`)}`, userA.id)).items, []);

    const requestId = `v3-message-${suffix}`;
    const send = () => callApi(`/api/v1/conversations/${created.id}/messages`, userA.id, {
      method: 'POST', headers: { 'x-request-id': requestId }, body: JSON.stringify({ content: 'Hello PostgreSQL conversation.' })
    });
    const [sendOne, sendTwo] = await Promise.all([send(), send()]);
    assert.equal(sendOne.status, 200);
    assert.equal(sendTwo.status, 200);
    const result = await readBody<{
      userMessage: { id: string; role: string; content: string };
      assistantMessage: { id: string; role: string; content: string; metadata: Record<string, unknown> };
    }>(sendOne);
    const retry = await readBody<{ userMessage: { id: string }; assistantMessage: { id: string } }>(sendTwo);
    assert.equal(result.userMessage.role, 'user');
    assert.equal(result.assistantMessage.role, 'assistant');
    assert.match(result.assistantMessage.content, /Test provider response/);
    assert.equal(result.assistantMessage.metadata.promptId, 'assistant.default');
    assert.match(String(result.assistantMessage.metadata.promptChecksum), /^[a-f0-9]{64}$/);
    assert.equal(retry.userMessage.id, result.userMessage.id);
    assert.equal(retry.assistantMessage.id, result.assistantMessage.id);
    assert.equal(providerCalls, 1);

    const feedback = (messageId: string, rating: string | null, owner = userA.id) =>
      callApi(`/api/v1/conversations/${created.id}/messages/${messageId}/feedback`, owner, {
        method: 'PUT', body: JSON.stringify({ rating })
      });
    for (const rating of ['helpful', 'unhelpful', null]) {
      const message = await readBody<typeof result.assistantMessage>(await feedback(result.assistantMessage.id, rating));
      const expected = { ...result.assistantMessage.metadata, ...(rating === null ? {} : { feedback: rating }) };
      assert.deepEqual(message, { ...result.assistantMessage, metadata: expected });
      assert.deepEqual((await models.Message.findByPk(message.id))?.metadata, expected);
    }
    assert.equal((await feedback(result.userMessage.id, 'helpful')).status, 404);
    assert.equal((await feedback(result.assistantMessage.id, 'helpful', userB.id)).status, 404);

    const orchestrationMemories = await Promise.all([
      models.Memory.create({
        userId: userA.id, projectId: null, conversationId: null, scope: 'USER', type: 'USER_FACT',
        key: `orchestrator-user-${suffix}`, value: 'User preference context', description: null, source: 'USER_EXPLICIT'
      }),
      models.Memory.create({
        userId: userA.id, projectId: projectA.id, conversationId: null, scope: 'PROJECT', type: 'PROJECT_FACT',
        key: `orchestrator-project-${suffix}`, value: 'Project reference context', description: null, source: 'USER_EXPLICIT'
      }),
      models.Memory.create({
        userId: userA.id, projectId: null, conversationId: created.id, scope: 'CONVERSATION', type: 'TASK_CONTEXT',
        key: `orchestrator-conversation-${suffix}`, value: 'Conversation reference context', description: null, source: 'USER_EXPLICIT'
      })
    ]);
    memories.push(...orchestrationMemories.map((memory) => memory.id));
    const orchestrationRequestId = `v3-orchestrator-${suffix}`;
    const orchestrationIdempotencyKey = `stable-orchestrator-${suffix}`;
    let orchestrationAttempt = 0;
    const orchestrate = () => {
      orchestrationAttempt += 1;
      return callApi('/api/v1/ai/orchestrate', userA.id, {
      method: 'POST', headers: {
        'x-request-id': `${orchestrationRequestId}-${orchestrationAttempt}`,
        'idempotency-key': orchestrationIdempotencyKey
      },
      body: JSON.stringify({ conversationId: created.id, content: 'Summarize report.pdf in bullet points.' })
      });
    };
    const [orchestratedResponse, concurrentRetryResponse] = await Promise.all([orchestrate(), orchestrate()]);
    assert.equal(orchestratedResponse.status, 200);
    assert.equal(concurrentRetryResponse.status, 200);
    const orchestrated = await readBody<{
      userMessage: { id: string };
      assistantMessage: { id: string; content: string };
      execution: { executionId: string; requestId: string; fallbackUsed: boolean; cost: { value: number | null; type: string } };
    }>(orchestratedResponse);
    const concurrentRetry = await readBody<{
      userMessage: { id: string };
      assistantMessage: { id: string };
      execution: { executionId: string; requestId: string };
    }>(concurrentRetryResponse);
    assert.equal(orchestrated.assistantMessage.content, 'Test provider response: Summarize report.pdf in bullet points.');
    assert.notEqual(orchestrated.execution.executionId, orchestrated.execution.requestId);
    assert.ok([`${orchestrationRequestId}-1`, `${orchestrationRequestId}-2`].includes(orchestrated.execution.requestId));
    assert.equal(orchestrated.execution.fallbackUsed, false);
    assert.equal(orchestrated.execution.cost.value, null);
    const orchestratorRequest = generatedRequests[1];
    assert.ok(orchestratorRequest);
    assert.ok([`${orchestrationRequestId}-1`, `${orchestrationRequestId}-2`].includes(orchestratorRequest.requestId));
    assert.equal(orchestratorRequest.metadata?.executionId, orchestrated.execution.executionId);
    assert.equal(orchestratorRequest.parameters?.maxTokens, config.backend.orchestratorOutputMaxTokens);
    const memoryContext = orchestratorRequest.messages.find((message) => message.content.includes('Relevant retained memory'));
    assert.ok(memoryContext);
    assert.match(memoryContext.content, /User preference context/);
    assert.match(memoryContext.content, /Project reference context/);
    assert.match(memoryContext.content, /Conversation reference context/);
    assert.equal(concurrentRetry.userMessage.id, orchestrated.userMessage.id);
    assert.equal(concurrentRetry.assistantMessage.id, orchestrated.assistantMessage.id);
    assert.equal(concurrentRetry.execution.executionId, orchestrated.execution.executionId);
    assert.notEqual(concurrentRetry.execution.requestId, orchestrated.execution.requestId);
    const orchestratorRetry = await readBody<{
      userMessage: { id: string };
      assistantMessage: { id: string };
      execution: { executionId: string; requestId: string };
    }>(await orchestrate());
    assert.equal(orchestratorRetry.userMessage.id, orchestrated.userMessage.id);
    assert.equal(orchestratorRetry.assistantMessage.id, orchestrated.assistantMessage.id);
    assert.equal(orchestratorRetry.execution.executionId, orchestrated.execution.executionId);
    assert.equal(orchestratorRetry.execution.requestId, `${orchestrationRequestId}-3`);
    assert.equal(providerCalls, 2);
    const deniedOrchestration = await callApi('/api/v1/ai/orchestrate', userB.id, {
      method: 'POST', body: JSON.stringify({ conversationId: created.id, content: 'Must not execute.' })
    });
    assert.equal(deniedOrchestration.status, 404);
    assert.equal(providerCalls, 2);

    const persisted = await models.Message.findAll({ where: { conversationId: created.id }, order: [['createdAt', 'ASC'], ['id', 'ASC']] });
    assert.equal(persisted.length, 4);
    assert.equal(persisted[0].requestId, requestId);
    assert.equal(persisted[0].role, 'user');
    assert.equal(persisted[1].role, 'assistant');
    assert.equal(persisted[1].metadata.promptId, 'assistant.default');
    assert.ok(persisted[1].metadata.promptChecksum);
    await assert.rejects(() => models.Message.create({
      conversationId: created.id,
      userId: userA.id,
      requestId,
      role: 'user',
      content: 'duplicate physical row',
      metadata: {}
    }));
    assert.equal(await models.Message.count({ where: { conversationId: created.id } }), 4);

    const history = await readBody<{ items: Array<{ role: string; content: string }> }>(await callApi(`/api/v1/conversations/${created.id}/messages?limit=10`, userA.id));
    assert.deepEqual(history.items.map((message) => message.role), ['user', 'assistant', 'user', 'assistant']);

    const changedRequest = await callApi(`/api/v1/conversations/${created.id}/messages`, userA.id, {
      method: 'POST', headers: { 'x-request-id': requestId }, body: JSON.stringify({ content: 'Different content' })
    });
    assert.equal(changedRequest.status, 409);

    for (const [method, path, init] of [
      ['GET', `/api/v1/conversations/${created.id}`, undefined],
      ['GET', `/api/v1/conversations/${created.id}/messages`, undefined],
      ['POST', `/api/v1/conversations/${created.id}/messages`, { method: 'POST', body: JSON.stringify({ content: 'unauthorized' }) }],
      ['PATCH', `/api/v1/conversations/${created.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'unauthorized' }) }],
      ['POST', `/api/v1/conversations/${created.id}/archive`, { method: 'POST', body: '{}' }]
    ] as const) {
      const denied = await callApi(path, userB.id, { ...init, method });
      assert.equal(denied.status, 404);
    }

    const crossProject = await callApi('/api/v1/conversations', userA.id, {
      method: 'POST', body: JSON.stringify({ projectId: projectB.id })
    });
    assert.equal(crossProject.status, 400);

    const archived = await callApi(`/api/v1/conversations/${created.id}/archive`, userA.id, { method: 'POST', body: '{}' });
    assert.equal(archived.status, 200);
    assert.equal((await feedback(result.assistantMessage.id, 'helpful')).status, 409);
    const afterArchiveHistory = await callApi(`/api/v1/conversations/${created.id}/messages`, userA.id);
    assert.equal(afterArchiveHistory.status, 200);
    const afterArchiveMessage = await callApi(`/api/v1/conversations/${created.id}/messages`, userA.id, {
      method: 'POST', headers: { 'x-request-id': `v3-archived-${suffix}` }, body: JSON.stringify({ content: 'reject this' })
    });
    assert.equal(afterArchiveMessage.status, 409);
    const storedArchive = await models.Conversation.findByPk(created.id);
    assert.equal(storedArchive?.status, 'archived');

    for (const [index, failure] of (['timeout', 'rate_limit', 'unavailable', 'invalid_response'] as const).entries()) {
      const failureConversation = await models.Conversation.create({ userId: userA.id, projectId: null, title: `Failure ${index} ${suffix}` });
      conversations.push(failureConversation.id);
      const failureRegistry = new LLMProviderRegistry();
      failureRegistry.register(new DeterministicTestLLMProvider(failure));
      const failureService = new ConversationService(
        new ConversationRepository(models),
        createConfiguredPromptManager(config),
        new LLMService(failureRegistry),
        {
          defaultPageSize: config.backend.conversationDefaultPageSize,
          maxPageSize: config.backend.conversationMaxPageSize,
          maxMessageCharacters: config.backend.conversationMaxMessageCharacters,
          maxAssistantCharacters: config.backend.conversationMaxAssistantCharacters,
          maxHistoryMessages: config.backend.conversationMaxHistoryMessages,
          maxContextCharacters: config.backend.conversationMaxContextCharacters,
          maxMetadataBytes: config.backend.conversationMaxMetadataBytes
        }
      );
      await assert.rejects(() => failureService.sendMessage({ userId: userA.id, conversationId: failureConversation.id, requestId: `v3-failure-${index}-${suffix}`, content: 'Persist before failure.' }), (error: ConversationError) => error.code === 'CONVERSATION_GENERATION_FAILED');
      const failedAttemptMessages = await models.Message.findAll({ where: { conversationId: failureConversation.id } });
      assert.equal(failedAttemptMessages.filter((message) => message.role === 'user').length, 1);
      assert.equal(failedAttemptMessages.filter((message) => message.role === 'assistant').length, 0);
      assert.ok(await models.Message.findOne({ where: { conversationId: failureConversation.id, role: 'user' } }));
    }

    const boundaryConversation = await models.Conversation.create({ userId: userA.id, projectId: null, title: `Boundary ${suffix}` });
    conversations.push(boundaryConversation.id);
    const filtered = `/api/v1/conversations?status=active&q=${suffix}`;
    const all = await search(filtered, userA.id);
    const first = await search(`${filtered}&limit=2`, userA.id);
    assert.ok(first.nextCursor);
    const next = await search(`${filtered}&limit=2&cursor=${encodeURIComponent(first.nextCursor)}`, userA.id);
    assert.deepEqual([...first.items, ...next.items], all.items.slice(0, 4));
    assert.ok(!all.items.some(item => item.id === created.id));
    const wrongThread = await callApi(`/api/v1/conversations/${boundaryConversation.id}/messages/${result.assistantMessage.id}/feedback`, userA.id, {
      method: 'PUT', body: JSON.stringify({ rating: 'helpful' })
    });
    assert.equal(wrongThread.status, 404);
    const boundaryService = new ConversationService(
      new ConversationRepository(models),
      createConfiguredPromptManager(config),
      {
        generate: async (request: LLMRequest): Promise<LLMResponse> => {
          const committedUserMessage = await models.Message.findOne({ where: { conversationId: boundaryConversation.id, requestId: request.requestId, role: 'user' } });
          assert.ok(committedUserMessage, 'user message must be visible to an independent query before LLM execution');
          return { requestId: request.requestId, provider: 'test', model: 'test-model', content: 'boundary response', finishReason: 'stop', latencyMs: 1 };
        }
      } as LLMService,
      {
        defaultPageSize: config.backend.conversationDefaultPageSize,
        maxPageSize: config.backend.conversationMaxPageSize,
        maxMessageCharacters: config.backend.conversationMaxMessageCharacters,
        maxAssistantCharacters: config.backend.conversationMaxAssistantCharacters,
        maxHistoryMessages: config.backend.conversationMaxHistoryMessages,
        maxContextCharacters: config.backend.conversationMaxContextCharacters,
        maxMetadataBytes: config.backend.conversationMaxMetadataBytes
      }
    );
    const boundaryResult = await boundaryService.sendMessage({
      userId: userA.id,
      conversationId: boundaryConversation.id,
      requestId: `v3-boundary-${suffix}`,
      content: 'Commit user input before invoking the model.'
    });
    assert.equal(boundaryResult.assistantMessage.content, 'boundary response');

    const committedId = randomUUID();
    await sequelize.transaction(async (transaction) => {
      await models.User.create({ id: committedId, email: `commit-${suffix}@example.test`, displayName: 'Commit test' }, { transaction });
    });
    assert.ok(await models.User.findByPk(committedId));
    await models.User.destroy({ where: { id: committedId } });

    const rolledBackId = randomUUID();
    await assert.rejects(() => sequelize.transaction(async (transaction) => {
      await models.User.create({ id: rolledBackId, email: `rollback-${suffix}@example.test`, displayName: 'Rollback test' }, { transaction });
      throw new Error('intentional rollback');
    }));
    assert.equal(await models.User.findByPk(rolledBackId), null);

    const invalidConversationId = randomUUID();
    await assert.rejects(() => models.Message.create({
      conversationId: invalidConversationId, userId: userA.id, role: 'user', content: 'FK check', metadata: {}
    }));
    await assert.rejects(() => models.Conversation.create({ userId: randomUUID(), projectId: null, title: 'invalid user FK' }));
    await assert.rejects(() => models.Conversation.create({ userId: userA.id, projectId: randomUUID(), title: 'invalid project FK' }));

    const privilege = await sequelize.query<{ rolsuper: boolean; rolcreatedb: boolean; rolcreaterole: boolean }>(
      'SELECT rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user', { type: QueryTypes.SELECT }
    );
    const privilegeRow = privilege[0];
    assert.ok(privilegeRow);
    assert.equal(privilegeRow.rolsuper, isPostgresAdmin);
    assert.equal(privilegeRow.rolcreatedb, isPostgresAdmin);
    assert.equal(privilegeRow.rolcreaterole, isPostgresAdmin);
  } finally {
    if (server) await new Promise<void>((resolve) => server?.close(() => resolve()));
    if (conversations.length) await models.Message.destroy({ where: { conversationId: { [Op.in]: conversations } } });
    if (memories.length) await models.Memory.destroy({ where: { id: { [Op.in]: memories } } });
    if (conversations.length) await models.Conversation.destroy({ where: { id: { [Op.in]: conversations } } });
    if (projects.length) await models.Project.destroy({ where: { id: { [Op.in]: projects } } });
    if (users.length) await models.User.destroy({ where: { id: { [Op.in]: users } } });
    await closeDatabase();
  }
});
