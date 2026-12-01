import test from 'node:test';
import assert from 'node:assert/strict';

import { AIEngineClient, type FetchLike } from './ai-engine.client.js';
import { RegisteredNeuralModelExecutor } from './neural-model.executor.js';
import type { ApiConfig } from '../../config/env.js';
import type { NeuralModelDescriptor } from './ai-engine.types.js';

const config = {
  backend: {
    nodeEnv: 'test',
    aiEngineUrl: 'http://ai-engine:8000',
    aiEngineEnabled: true,
    aiEngineAuthEnabled: false,
    aiEngineInternalToken: 'internal-token',
    aiEngineTimeout: 1000,
    aiEngineConnectTimeout: 100,
    bodyLimit: '1mb',
    corsOrigin: '*'
  }
} as ApiConfig;

const descriptor = {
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
  status: 'ENABLED' as const,
  maxInputBytes: 32,
  maxOutputBytes: 64,
  timeoutMs: 100
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

test('registered executor checks descriptor limits and runs the allowlisted model', async () => {
  const calls: string[] = [];
  const fetchLike: FetchLike = async (url, init) => {
    calls.push(url);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer internal-token');
    if (url.endsWith('/test.classifier.v1')) {
      return jsonResponse({ success: true, data: descriptor, requestId: 'request-1' });
    }
    return jsonResponse({
      success: true,
      data: {
        modelId: descriptor.modelId,
        modelVersion: descriptor.version,
        result: { label: 'class_1', score: 0.8 },
        metadata: {
          requestId: 'request-1',
          executionId: 'execution-1',
          modelId: descriptor.modelId,
          modelVersion: descriptor.version,
          modelType: descriptor.modelType,
          taskType: descriptor.taskType,
          queueWaitMs: 1,
          latencyMs: 1,
          totalLatencyMs: 2,
          deterministic: true,
          framework: 'python',
          status: 'COMPLETED'
        }
      },
      requestId: 'request-1'
    });
  };
  const executor = new RegisteredNeuralModelExecutor(new AIEngineClient(config, fetchLike));
  const result = await executor.execute({
    modelId: descriptor.modelId,
    operation: 'predict',
    input: { features: [0.8] },
    requestId: 'request-1',
    executionId: 'execution-1'
  });
  assert.deepEqual(result.result, { label: 'class_1', score: 0.8 });
  assert.equal(calls.length, 2);
});

test('registered executor rejects disabled and oversized inputs before inference', async () => {
  let inferenceCalls = 0;
  let currentDescriptor: NeuralModelDescriptor = descriptor;
  const fetchLike: FetchLike = async (url) => {
    if (url.endsWith('/test.classifier.v1')) {
      return jsonResponse({ success: true, data: currentDescriptor, requestId: 'request-2' });
    }
    inferenceCalls += 1;
    return jsonResponse({});
  };
  const executor = new RegisteredNeuralModelExecutor(new AIEngineClient(config, fetchLike));
  const request = {
    modelId: descriptor.modelId,
    operation: 'predict' as const,
    input: { features: [0.8] },
    requestId: 'request-2',
    executionId: 'execution-2'
  };
  currentDescriptor = { ...descriptor, status: 'DISABLED' };
  await assert.rejects(
    () => executor.execute(request),
    (error: { code?: string }) => error.code === 'MODEL_DISABLED'
  );
  currentDescriptor = { ...descriptor, maxInputBytes: 1 };
  await assert.rejects(
    () => executor.execute(request),
    (error: { code?: string }) => error.code === 'MODEL_INPUT_TOO_LARGE'
  );
  assert.equal(inferenceCalls, 0);
});
