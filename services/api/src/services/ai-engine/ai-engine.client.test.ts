import test from 'node:test';
import assert from 'node:assert/strict';

import { AIEngineClient, type FetchLike } from './ai-engine.client.js';
import { AIEngineClientError } from './ai-engine.errors.js';
import type { ApiConfig } from '../../config/env.js';
import type { NeuralModelDescriptor } from './ai-engine.types.js';

function config(overrides: Partial<ApiConfig['backend']> = {}): ApiConfig {
  return {
    backend: {
      nodeEnv: 'test',
      port: 3000,
      host: '0.0.0.0',
      logLevel: 'info',
      databaseUrl: 'postgres://unused',
      jwtSecret: 'test-secret',
      dbHost: 'localhost', dbPort: 5432, dbName: 'aios_test', dbUser: 'aios', dbPassword: 'unused',
      dbSsl: false, dbPoolMin: 0, dbPoolMax: 1, dbPoolAcquire: 100, dbPoolIdle: 100,
      ragEnabled: false, ragMaxTopK: 20, ragDefaultTopK: 5, ragScoreThreshold: 0,
      ragMaxContextChars: 12000, ragMaxResults: 50, ragMaxDocumentSize: 10485760, ragRetrievalTimeoutMs: 5000,
      redisUrl: 'redis://unused', redisHost: 'localhost', redisPort: 6379, redisRequired: false,
      aiEngineUrl: 'http://ai-engine:8000', aiEngineTimeout: 100, aiEngineConnectTimeout: 100,
      aiEngineEnabled: true, aiEngineInternalToken: 'token', aiEngineAuthEnabled: true,
      llmDefaultProvider: 'test', llmDefaultModel: 'test-model', llmRequestTimeout: 100, llmConnectTimeout: 100,
      openaiApiKey: '', openaiDefaultModel: '', openaiRequestTimeout: 100, openaiMaxRetries: 0,
      anthropicApiKey: '', anthropicDefaultModel: '', anthropicDefaultMaxTokens: 1024, anthropicRequestTimeout: 100, anthropicMaxRetries: 0,
      llmPrimaryProvider: 'test', llmFallbackProvider: '', llmFallbackEnabled: false, llmMaxFallbackAttempts: 1, llmRoutingConfig: '',
      taskUnderstandingLlmEnabled: false, taskUnderstandingLlmTimeoutMs: 10000,
      taskUnderstandingLiveEvaluationEnabled: false,
      promptRootDir: '../../prompts', promptMaxDefinitionBytes: 65536, promptMaxMessageBytes: 16384, promptMaxVariables: 50, promptMaxRenderedBytes: 65536,
      conversationDefaultPageSize: 20, conversationMaxPageSize: 100, conversationMaxMessageCharacters: 10000,
      conversationMaxAssistantCharacters: 50000, conversationMaxHistoryMessages: 100, conversationMaxContextCharacters: 100000, conversationMaxMetadataBytes: 8192,
      orchestratorTimeoutMs: 60000, orchestratorMemoryMaxItems: 10, orchestratorMemoryMaxCharacters: 12000,
      orchestratorContextMaxTokens: 32768, orchestratorOutputMaxTokens: 1024, orchestratorMemoryMaxTokens: 2048, orchestratorHistoryMaxTokens: 16384,
      developmentAuthEnabled: false,
      shutdownTimeoutMs: 1000,
      memoryMaxItems: 50,
      memoryMaxValueSize: 10000,
      memoryMaxDescriptionSize: 2000,
      memoryMaxMetadataSize: 10000,
      knowledgeStorageRoot: './storage/knowledge',
      knowledgeMaxProcessingBytes: 10485760,
      knowledgeMaxTextChars: 500000,
      knowledgeMaxChunks: 5000,
      knowledgeMaxChunkChars: 4000,
      knowledgeChunkOverlapChars: 400,
      knowledgeMaxMetadataBytes: 16384,
      knowledgeMaxJsonDepth: 20,
      knowledgeMaxJsonArrayItems: 10000,
      knowledgeMaxCsvRows: 100000,
      knowledgeMaxCsvColumns: 200,
      knowledgeProcessingTimeoutMs: 30000,
      embeddingDefaultProvider: 'test',
      embeddingDefaultModel: 'test-embedding-v1',
      embeddingRequestTimeout: 30000,
      embeddingConnectTimeout: 5000,
      embeddingMaxBatchSize: 32,
      embeddingMaxInputLength: 10000,
      embeddingMaxRetries: 1,
      openaiEmbeddingApiKey: '',
      openaiEmbeddingDefaultModel: 'text-embedding-3-small',
      redisEnabled: false,
      bodyLimit: '1mb', corsOrigin: '*',
      ...overrides
    },
    aiEngine: { pythonEnv: 'test', aiEnginePort: 8000, modelDirectory: './models', logLevel: 'info', llmProvider: 'none', embeddingProvider: 'none' }
  };
}

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const context = { requestId: 'node-python-1', userId: null, projectId: null, conversationId: null };

test('AI client maps a successful Python inference response', async () => {
  const fetchLike: FetchLike = async (_input, init) => {
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer token');
    assert.equal(new Headers(init?.headers).get('X-Request-ID'), context.requestId);
    return response(200, { success: true, data: { operation: 'test.inference', output: { sum: 6, count: 3 }, model: { name: 'deterministic-test', version: '1.0.0' }, latencyMs: 1, device: 'cpu' }, requestId: context.requestId });
  };
  const result = await new AIEngineClient(config(), fetchLike).executeTestInference([1, 2, 3], context);
  assert.deepEqual(result.output, { sum: 6, count: 3 });
});

test('AI client maps timeout and validation failures', async () => {
  const timeoutFetch: FetchLike = async (_input, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  });

  test('AI client executes only the internal neural model contract with propagated identity and no retries', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const descriptor: NeuralModelDescriptor = {
      modelId: 'test.classifier.v1',
      version: '1',
      displayName: 'Reference classifier',
      modelType: 'CLASSIFIER',
      taskType: 'CLASSIFICATION',
      framework: 'python',
      inputSchema: {},
      outputSchema: {},
      capabilities: ['predict'],
      deterministic: true,
      status: 'ENABLED',
      maxInputBytes: 8192,
      maxOutputBytes: 1024,
      timeoutMs: 1000
    };
    const fetchLike: FetchLike = async (input, init) => {
      calls.push({ url: input, init });
      if (input.endsWith('/test.classifier.v1')) {
        return response(200, { success: true, data: descriptor, requestId: context.requestId });
      }
      return response(200, {
        success: true,
        data: {
          modelId: 'test.classifier.v1',
          modelVersion: '1',
          result: { label: 'class_1', score: 0.8 },
          metadata: {
            requestId: context.requestId,
            executionId: 'execution-1',
            modelId: 'test.classifier.v1',
            modelVersion: '1',
            modelType: 'CLASSIFIER',
            taskType: 'CLASSIFICATION',
            latencyMs: 1,
            totalLatencyMs: 2,
            deterministic: true,
            framework: 'python',
            status: 'COMPLETED'
          }
        },
        requestId: context.requestId
      });
    };
    const signal = new AbortController().signal;
    const result = await new AIEngineClient(config({ aiEngineAuthEnabled: false }), fetchLike).executeNeuralModel({
      modelId: descriptor.modelId,
      operation: 'predict',
      input: { features: [0.2, 0.8] },
      requestId: context.requestId,
      executionId: 'execution-1',
      timeoutMs: 500,
      signal
    });
    assert.deepEqual(result.result, { label: 'class_1', score: 0.8 });
    assert.equal(calls.length, 1);
    assert.equal(new Headers(calls[0].init?.headers).get('Authorization'), 'Bearer token');
    assert.equal(new Headers(calls[0].init?.headers).get('X-Execution-ID'), 'execution-1');
    assert.equal(new Headers(calls[0].init?.headers).get('X-Request-ID'), context.requestId);
    assert.equal(calls[0].init?.signal instanceof AbortSignal, true);
  });

  test('AI client normalizes model failures and never retries deterministic inference', async () => {
    let calls = 0;
    const fetchLike: FetchLike = async () => {
      calls += 1;
      return response(500, {
        success: false,
        error: { code: 'MODEL_EXECUTION_ERROR', message: 'safe error' },
        requestId: context.requestId
      });
    };
    await assert.rejects(
      () => new AIEngineClient(config(), fetchLike).executeNeuralModel({
        modelId: 'test.classifier.v1',
        operation: 'predict',
        input: { features: [1] },
        requestId: context.requestId,
        executionId: 'execution-2'
      }),
      (error: AIEngineClientError) => error.code === 'MODEL_EXECUTION_ERROR'
    );
    assert.equal(calls, 1);
  });

  test('AI client distinguishes model deadlines from transport connection timeouts', async () => {
    const timeoutFetch: FetchLike = async (_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    });
    await assert.rejects(
      () => new AIEngineClient(config({ aiEngineTimeout: 5 }), timeoutFetch).executeNeuralModel({
        modelId: 'test.classifier.v1',
        operation: 'predict',
        input: { features: [0.8] },
        requestId: context.requestId,
        executionId: 'execution-timeout',
        timeoutMs: 5
      }),
      (error: AIEngineClientError) => error.code === 'MODEL_TIMEOUT' && error.statusCode === 504
    );
  });
  await assert.rejects(() => new AIEngineClient(config({ aiEngineTimeout: 10 }), timeoutFetch).executeTestInference([1], context), (error: AIEngineClientError) => error.code === 'AI_ENGINE_TIMEOUT');

  const unavailableFetch: FetchLike = async () => { throw new Error('network'); };
  await assert.rejects(() => new AIEngineClient(config(), unavailableFetch).executeTestInference([1], context), (error: AIEngineClientError) => error.code === 'AI_ENGINE_UNAVAILABLE');

  const invalidFetch: FetchLike = async () => response(422, { success: false, error: { code: 'VALIDATION_ERROR', message: 'bad' }, requestId: context.requestId });
  await assert.rejects(() => new AIEngineClient(config(), invalidFetch).executeTestInference([1], context), (error: AIEngineClientError) => error.code === 'AI_VALIDATION_ERROR');
});
