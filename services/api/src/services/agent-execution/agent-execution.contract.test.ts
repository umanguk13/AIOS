import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AgentExecutionError,
  assertExecutionTransition,
  assertStepTransition,
  parseAgentExecutionRequest
} from './agent-execution.contract.js';

const request = {
  schemaVersion: '1.0',
  requestId: 'request-1',
  agentId: 'agent-1',
  agentVersion: '1.0.0',
  requestedCapability: 'task.text.generation',
  plan: {},
  idempotencyKey: 'key-12345678',
  deadline: '2026-11-16T12:00:00.000Z',
  budget: {
    executionUnits: 1,
    maxSteps: 1,
    maxDurationMs: 1000,
    maxRetriesPerStep: 0,
    maxInputBytes: 1024,
    maxOutputBytes: 1024
  }
};

test('execution request validation rejects unknown fields and sensitive metadata', () => {
  assert.throws(() => parseAgentExecutionRequest({ ...request, unexpected: true }), {
    code: 'EXECUTION_REQUEST_INVALID'
  });
  assert.throws(() => parseAgentExecutionRequest({
    ...request,
    metadata: { nested: { accessToken: 'not persisted' } }
  }), {
    code: 'EXECUTION_REQUEST_INVALID'
  });
});

test('execution request validation enforces schema version and bounded budgets', () => {
  assert.throws(() => parseAgentExecutionRequest({ ...request, schemaVersion: '2.0' }), {
    code: 'EXECUTION_SCHEMA_UNSUPPORTED'
  });
  assert.throws(() => parseAgentExecutionRequest({
    ...request,
    budget: { ...request.budget, maxSteps: 21 }
  }), {
    code: 'EXECUTION_REQUEST_INVALID'
  });
});

test('execution and step transitions reject terminal reuse', () => {
  assertExecutionTransition('RUNNING', 'COMPLETED');
  assertStepTransition('RUNNING', 'COMPLETED');
  assert.throws(() => assertExecutionTransition('COMPLETED', 'RUNNING'), AgentExecutionError);
  assert.throws(() => assertStepTransition('FAILED', 'READY'), AgentExecutionError);
});
