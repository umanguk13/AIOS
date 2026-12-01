import test from 'node:test';
import assert from 'node:assert/strict';
import type { ConversationDTO, SendConversationMessageInput, SendConversationMessageResult } from '../conversations/conversation.types.js';
import type { MemoryResponse } from '../memories/memory.types.js';
import { OrchestratorService } from './orchestrator.service.js';
import { TaskUnderstandingService } from './task-understanding.service.js';

const USER = '00000000-0000-4000-8000-000000000001';
const CONVERSATION = '00000000-0000-4000-8000-000000000002';
const PROJECT = '00000000-0000-4000-8000-000000000003';

const conversation: ConversationDTO = {
  id: CONVERSATION, userId: USER, projectId: PROJECT, title: null, status: 'active', metadata: {},
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z'
};
const memory = (scope: 'USER' | 'PROJECT' | 'CONVERSATION', key: string) => ({
  id: key, userId: USER, projectId: scope === 'PROJECT' ? PROJECT : null,
  conversationId: scope === 'CONVERSATION' ? CONVERSATION : null, scope, type: 'USER_FACT', key,
  value: 'retained value', description: null, status: 'ACTIVE', source: 'USER_EXPLICIT',
  confidence: 1, importance: 1, metadata: {}, expiresAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z'
} as MemoryResponse);

const limits = {
  timeoutMs: 1000, maxMemoryItems: 5, maxMemoryContextCharacters: 2000, maxMessageCharacters: 200,
  contextMaxTokens: 8192, outputMaxTokens: 512, memoryMaxTokens: 1024, historyMaxTokens: 4096
};

test('orchestrator composes authorized scoped memory and delegates message persistence/generation once', async () => {
  const retrieved: string[] = [];
  let sent: SendConversationMessageInput | undefined;
  let providerResult: SendConversationMessageResult | undefined;
  const projectContextService = {
    getProject: async (userId: string, projectId: string) => {
      assert.equal(userId, USER);
      assert.equal(projectId, PROJECT);
      return {
        id: PROJECT, ownerId: USER, name: 'Prototype', description: 'Project context',
        status: 'active' as const, createdAt: conversation.createdAt, updatedAt: conversation.updatedAt
      };
    }
  };
  const service = new OrchestratorService(
    {
      getConversation: async (userId: string, conversationId: string) => {
        assert.equal(userId, USER);
        assert.equal(conversationId, CONVERSATION);
        return conversation;
      },
      sendMessage: async (input: SendConversationMessageInput) => {
        sent = input;
        return providerResult!;
      }
    } as never,
    {
      getRelevantMemory: async (context) => {
        retrieved.push(context.scope);
        assert.equal(context.userId, USER);
        assert.equal(context.requestId, 'request-1');
        return [memory(context.scope, context.scope.toLowerCase())];
      }
    },
    limits,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    projectContextService
  );
  providerResult = {
    conversation,
    userMessage: { id: 'user-message', conversationId: CONVERSATION, role: 'user', content: 'hello', metadata: {}, createdAt: conversation.createdAt },
    assistantMessage: { id: 'assistant-message', conversationId: CONVERSATION, role: 'assistant', content: 'reply', metadata: {}, createdAt: conversation.updatedAt }
  };

  const result = await service.orchestrate({
    userId: USER, conversationId: CONVERSATION, requestId: 'request-1', content: 'hello'
  });
  assert.deepEqual(retrieved, ['USER', 'PROJECT', 'CONVERSATION']);
  assert.equal(sent?.userId, USER);
  assert.equal(sent?.requestId, 'request-1');
  assert.notEqual(result.execution.executionId, result.execution.requestId);
  assert.equal(result.execution.state, 'COMPLETED');
  assert.deepEqual(result.execution.cost, { value: null, currency: null, type: 'unavailable' });
  assert.match(String(sent?.additionalSystemContext), /Authorized context sources/);
  assert.match(String(sent?.additionalSystemContext), /userMemories/);
  assert.match(String(sent?.additionalSystemContext), /projectMemories/);
  assert.match(String(sent?.additionalSystemContext), /conversationMemories/);
  assert.match(String(sent?.additionalSystemContext), /retained value/);
  assert.match(String(sent?.additionalSystemContext), /Project context/);
  assert.equal(result.assistantMessage.content, 'reply');
});

test('orchestrator continues without memory and marks the unavailable source in context', async () => {
  let sent: SendConversationMessageInput | undefined;
  const service = new OrchestratorService(
    {
      getConversation: async () => ({ ...conversation, projectId: null }),
      sendMessage: async (input: SendConversationMessageInput) => {
        sent = input;
        return {
          conversation,
          userMessage: { id: 'u', metadata: {} } as never,
          assistantMessage: { id: 'a', content: 'reply', metadata: {} } as never
        };
      }
    } as never,
    { getRelevantMemory: async () => { throw new Error('Memory store unavailable.'); } },
    limits
  );

  const result = await service.orchestrate({
    userId: USER, conversationId: CONVERSATION, requestId: 'request-memory-down', content: 'hello'
  });

  assert.equal(result.assistantMessage.content, 'reply');
  assert.equal(result.execution.state, 'COMPLETED');
  assert.match(String(sent?.additionalSystemContext), /Memory context unavailable for scopes: user, conversation/);
  assert.match(String(sent?.additionalSystemContext), /Knowledge retrieval is unavailable/);
  assert.doesNotMatch(String(sent?.additionalSystemContext), /retained value/);
});

test('orchestrator omits oversized memory instead of breaking a valid conversation request', async () => {
  let sent: SendConversationMessageInput | undefined;
  const service = new OrchestratorService(
    {
      getConversation: async () => ({ ...conversation, projectId: null }),
      sendMessage: async (input: SendConversationMessageInput) => {
        sent = input;
        return {
          conversation,
          userMessage: { id: 'u', metadata: {} } as never,
          assistantMessage: { id: 'a', metadata: {} } as never
        };
      }
    } as never,
    { getRelevantMemory: async () => [memory('USER', 'memory')] },
    { ...limits, maxMemoryContextCharacters: 5 }
  );
  await service.orchestrate({ userId: USER, conversationId: CONVERSATION, requestId: 'request-2', content: 'hello' });
  assert.equal(sent?.additionalSystemContext, undefined);
});

test('orchestrator limits memory context by item count', async () => {
  let sent: SendConversationMessageInput | undefined;
  const service = new OrchestratorService(
    {
      getConversation: async () => ({ ...conversation, projectId: null }),
      sendMessage: async (input: SendConversationMessageInput) => {
        sent = input;
        return {
          conversation,
          userMessage: { id: 'u', metadata: {} } as never,
          assistantMessage: { id: 'a', metadata: {} } as never
        };
      }
    } as never,
    {
      getRelevantMemory: async (context) => {
        assert.equal(context.limit, 2);
        return [memory('USER', 'first'), memory('USER', 'second'), memory('USER', 'third')];
      }
    },
    { ...limits, maxMemoryItems: 2 }
  );
  await service.orchestrate({ userId: USER, conversationId: CONVERSATION, requestId: 'request-2a', content: 'hello' });
  assert.match(String(sent?.additionalSystemContext), /"key":"first"/);
  assert.match(String(sent?.additionalSystemContext), /"key":"second"/);
  assert.doesNotMatch(String(sent?.additionalSystemContext), /"key":"third"/);
});

test('orchestrator rejects invalid content before loading conversation context', async () => {
  let loadedConversation = false;
  const service = new OrchestratorService(
    { getConversation: async () => { loadedConversation = true; return conversation; }, sendMessage: async () => ({}) as never } as never,
    { getRelevantMemory: async () => [] },
    limits
  );
  await assert.rejects(
    service.orchestrate({ userId: USER, conversationId: CONVERSATION, requestId: 'request-3', content: '   ' }),
    (error: { code?: string }) => error.code === 'VALIDATION_ERROR'
  );
  assert.equal(loadedConversation, false);
});

test('orchestrator bounds caller wait when a delegated step stalls', async () => {
  const service = new OrchestratorService(
    { getConversation: () => new Promise<ConversationDTO>(() => undefined), sendMessage: async () => ({}) as never } as never,
    { getRelevantMemory: async () => [] },
    { ...limits, timeoutMs: 5 }
  );
  await assert.rejects(
    service.orchestrate({ userId: USER, conversationId: CONVERSATION, requestId: 'request-4', content: 'hello' }),
    (error: { code?: string }) => error.code === 'ORCHESTRATOR_TIMEOUT'
  );
});

test('orchestrator propagates client cancellation and reports a normalized cancelled error', async () => {
  const controller = new AbortController();
  const service = new OrchestratorService(
    {
      getConversation: async () => ({ ...conversation, projectId: null }),
      sendMessage: async (input: SendConversationMessageInput) => new Promise((_resolve, reject) => {
        input.signal?.addEventListener('abort', () => reject(new Error('cancelled')), { once: true });
        input.onStage?.('RESOLVING_PROMPT');
        input.onStage?.('RESOLVING_MODEL');
        input.onStage?.('EXECUTING_LLM');
      })
    } as never,
    { getRelevantMemory: async () => [] },
    limits
  );
  const pending = service.orchestrate({
    userId: USER, conversationId: CONVERSATION, requestId: 'request-cancelled',
    content: 'hello', signal: controller.signal
  });
  setTimeout(() => controller.abort(), 5);
  await assert.rejects(pending, (error: { code?: string }) => error.code === 'ORCHESTRATION_CANCELLED');
});

test('orchestrator invokes neural capability only through its internal executor boundary', async () => {
  let executedRequest: Record<string, unknown> | undefined;
  const neuralModels = {
    execute: async (request: Record<string, unknown>) => {
      executedRequest = request;
      return {
        modelId: 'test.classifier.v1',
        modelVersion: '1',
        result: { label: 'class_1', score: 0.8 },
        metadata: {
          requestId: String(request.requestId),
          executionId: String(request.executionId),
          modelId: 'test.classifier.v1',
          modelVersion: '1',
          modelType: 'CLASSIFIER',
          taskType: 'CLASSIFICATION',
          latencyMs: 1,
          totalLatencyMs: 2,
          deterministic: true,
          framework: 'python',
          status: 'COMPLETED' as const
        }
      };
    }
  };
  const service = new OrchestratorService(
    { getConversation: async () => conversation, sendMessage: async () => ({}) as never } as never,
    { getRelevantMemory: async () => [] },
    limits,
    undefined,
    undefined,
    neuralModels as never
  );
  const result = await service.executeNeuralModel({
    modelId: 'test.classifier.v1',
    operation: 'predict',
    input: { features: [0.2, 0.8] },
    requestId: 'internal-neural-request'
  });
  assert.equal(result.capability, 'NEURAL_MODEL');
  assert.deepEqual(result.output, { label: 'class_1', score: 0.8 });
  assert.equal(executedRequest?.requestId, 'internal-neural-request');
  assert.match(String(executedRequest?.executionId), /^[0-9a-f-]{36}$/);
});

test('chat orchestration marks specialized execution unavailable and does not pretend the neural model ran', async () => {
  let sent: SendConversationMessageInput | undefined;
  const neuralModels = {
    listModels: async () => [{
      modelId: 'test.classifier.v1',
      version: '1',
      displayName: 'Test classifier',
      modelType: 'CLASSIFIER',
      taskType: 'CLASSIFICATION',
      framework: 'python',
      inputSchema: {},
      outputSchema: {},
      capabilities: ['predict'],
      deterministic: true,
      status: 'ENABLED' as const,
      maxInputBytes: 65536,
      maxOutputBytes: 65536,
      timeoutMs: 5000
    }],
    execute: async () => { throw new Error('Chat must not execute a neural model without typed input.'); }
  };
  const service = new OrchestratorService(
    {
      getConversation: async () => ({ ...conversation, projectId: null }),
      sendMessage: async (input: SendConversationMessageInput) => {
        sent = input;
        return {
          conversation,
          userMessage: { id: 'user', metadata: {} } as never,
          assistantMessage: { id: 'assistant', metadata: {} } as never
        };
      }
    } as never,
    { getRelevantMemory: async () => [] },
    limits,
    undefined,
    undefined,
    neuralModels as never
  );
  const result = await service.orchestrate({
    userId: USER,
    conversationId: CONVERSATION,
    requestId: 'request-routing-1',
    content: 'Classify these records in this dataset'
  });
  assert.equal(result.execution.capability, 'LLM');
  assert.equal(result.execution.fallbackUsed, true);
  assert.equal(result.execution.routing?.requestedTask, 'CLASSIFICATION');
  assert.equal(result.execution.routing?.selectedCapability, 'NEURAL_MODEL');
  assert.equal(result.execution.routing?.actualCapability, 'LLM');
  assert.equal(result.execution.routing?.reasonCode, 'CHAT_RESPONSE_CONTRACT_REQUIRES_LLM');
  assert.match(String(sent?.additionalSystemContext), /specialized capability was not executed/);
  assert.match(String(sent?.additionalSystemContext), /Do not claim to have generated embeddings or run neural inference/);
});

test('ordinary explanatory conversation never requests the neural model catalog', async () => {
  let catalogCalls = 0;
  const service = new OrchestratorService(
    {
      getConversation: async () => ({ ...conversation, projectId: null }),
      sendMessage: async () => ({
        conversation,
        userMessage: { id: 'user', metadata: {} } as never,
        assistantMessage: { id: 'assistant', metadata: {} } as never
      })
    } as never,
    { getRelevantMemory: async () => [] },
    limits,
    undefined,
    undefined,
    {
      listModels: async () => { catalogCalls += 1; return []; }
    } as never
  );
  const result = await service.orchestrate({
    userId: USER,
    conversationId: CONVERSATION,
    requestId: 'request-routing-ordinary',
    content: 'Explain anomaly detection'
  });
  assert.equal(catalogCalls, 0);
  assert.equal(result.execution.capability, 'LLM');
  assert.equal(result.execution.routing?.requestedTask, 'TEXT_ANALYSIS');
  assert.equal(result.execution.routing?.fallbackUsed, false);
});

test('trusted internal task routing selects from the Python-owned catalog and rejects untrusted hints', async () => {
  const neuralModels = {
    listModels: async () => [{
      modelId: 'test.anomaly.v1',
      version: '2',
      displayName: 'Test anomaly detector',
      modelType: 'ANOMALY_DETECTOR',
      taskType: 'ANOMALY_DETECTION',
      framework: 'python',
      inputSchema: {},
      outputSchema: {},
      capabilities: ['predict'],
      deterministic: true,
      status: 'ENABLED' as const,
      maxInputBytes: 65536,
      maxOutputBytes: 65536,
      timeoutMs: 5000
    }]
  };
  const service = new OrchestratorService(
    { getConversation: async () => conversation, sendMessage: async () => ({}) as never } as never,
    { getRelevantMemory: async () => [] },
    limits,
    undefined,
    undefined,
    neuralModels as never
  );
  const decision = await service.routeTrustedTask({
    requestId: 'internal-routing-1',
    message: '',
    taskHint: 'ANOMALY_DETECTION'
  });
  assert.equal(decision.capability, 'NEURAL_MODEL');
  assert.equal(decision.modelId, 'test.anomaly.v1');
  await assert.rejects(
    service.routeTrustedTask({
      requestId: 'internal-routing-2',
      message: '',
      taskHint: 'AGENT'
    }),
    (error: { code?: string }) => error.code === 'ROUTING_UNSUPPORTED_TASK'
  );
});

test('trusted typed neural execution uses policy-selected catalog model, not a caller model ID', async () => {
  let executedModelId: string | undefined;
  const neuralModels = {
    listModels: async () => [{
      modelId: 'test.anomaly.v1',
      version: '2',
      displayName: 'Test anomaly detector',
      modelType: 'ANOMALY_DETECTOR',
      taskType: 'ANOMALY_DETECTION',
      framework: 'python',
      inputSchema: {},
      outputSchema: {},
      capabilities: ['predict'],
      deterministic: true,
      status: 'ENABLED' as const,
      maxInputBytes: 65536,
      maxOutputBytes: 65536,
      timeoutMs: 5000
    }],
    execute: async (request: { modelId: string; requestId: string; executionId: string }) => {
      executedModelId = request.modelId;
      return {
        modelId: request.modelId,
        modelVersion: '2',
        result: { anomalies: [] },
        metadata: {
          requestId: request.requestId,
          executionId: request.executionId,
          modelId: request.modelId,
          modelVersion: '2',
          modelType: 'ANOMALY_DETECTOR',
          taskType: 'ANOMALY_DETECTION',
          queueWaitMs: 0,
          latencyMs: 1,
          totalLatencyMs: 1,
          deterministic: true,
          framework: 'python',
          status: 'COMPLETED' as const
        }
      };
    }
  };
  const service = new OrchestratorService(
    { getConversation: async () => conversation, sendMessage: async () => ({}) as never } as never,
    { getRelevantMemory: async () => [] },
    limits,
    undefined,
    undefined,
    neuralModels as never
  );
  const result = await service.executeRoutedNeuralModel({
    requestId: 'typed-neural-1',
    taskHint: 'ANOMALY_DETECTION',
    input: { readings: [1, 2, 3] }
  });
  assert.equal(executedModelId, 'test.anomaly.v1');
  assert.equal(result.capability, 'NEURAL_MODEL');
  assert.equal(result.modelVersion, '2');
  assert.deepEqual(result.output, { anomalies: [] });
});

test('trusted embedding execution uses the existing embedding service boundary', async () => {
  let requestReceived: unknown;
  const embeddingResponse = {
    provider: 'test',
    model: 'test-embedding-v1',
    embeddings: [[0.1, 0.2]],
    dimensions: 2,
    latencyMs: 1,
    requestId: 'typed-embedding-1'
  };
  const service = new OrchestratorService(
    { getConversation: async () => conversation, sendMessage: async () => ({}) as never } as never,
    { getRelevantMemory: async () => [] },
    limits,
    undefined,
    undefined,
    undefined,
    {
      embed: async (request: unknown) => {
        requestReceived = request;
        return embeddingResponse;
      }
    } as never
  );
  const result = await service.executeRoutedEmbedding({
    requestId: 'typed-embedding-1',
    taskHint: 'EMBEDDING_GENERATION',
    input: 'trusted internal text'
  });
  assert.deepEqual(result, embeddingResponse);
  assert.deepEqual(requestReceived, {
    requestId: 'typed-embedding-1',
    input: 'trusted internal text'
  });
});

test('model-suggested sensitive capability never authorizes execution in the chat orchestrator', async () => {
  let chatCalls = 0;
  let neuralCalls = 0;
  const understanding = new TaskUnderstandingService({
    understand: async () => ({
      intent: 'FILE_APPLICATION_OPERATIONS',
      entities: [],
      constraints: [],
      contextReferences: [],
      requestedOutcome: { value: null, provenance: 'UNKNOWN', evidence: null },
      suggestedCapability: 'NEURAL_MODEL',
      clarificationRequired: false,
      clarificationQuestions: [],
      riskClassification: 'LOW',
      confidence: 1
    })
  });
  const service = new OrchestratorService(
    {
      getConversation: async () => ({ ...conversation, projectId: null }),
      sendMessage: async () => {
        chatCalls += 1;
        return {
          conversation,
          userMessage: { id: 'user', metadata: {} } as never,
          assistantMessage: { id: 'assistant', metadata: {} } as never
        };
      }
    } as never,
    { getRelevantMemory: async () => [] },
    limits,
    undefined,
    undefined,
    {
      listModels: async () => [],
      execute: async () => {
        neuralCalls += 1;
        throw new Error('Untrusted intent must not invoke neural execution.');
      }
    } as never,
    undefined,
    understanding
  );

  const result = await service.orchestrate({
    userId: USER,
    conversationId: CONVERSATION,
    requestId: 'request-sensitive-understanding',
    content: 'Delete the file report.pdf'
  });

  assert.equal(chatCalls, 1);
  assert.equal(neuralCalls, 0);
  assert.equal(result.execution.capability, 'LLM');
  assert.equal(result.taskUnderstanding.riskClassification, 'HIGH');
  assert.equal(result.taskUnderstanding.clarificationRequired, true);
});
