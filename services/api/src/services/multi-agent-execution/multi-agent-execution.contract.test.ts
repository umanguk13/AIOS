import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  assertMultiAgentRunTransition,
  assertMultiAgentStepTransition,
  parseMultiAgentExecutionRequest
} from './multi-agent-execution.contract.js';

test('multi-agent execution request validates version, identifiers, and bounded budgets', () => {
  const request = createRequest();
  assert.equal(parseMultiAgentExecutionRequest(request).runId, request.runId);

  assert.throws(() => parseMultiAgentExecutionRequest({
    ...request,
    schemaVersion: '2.0'
  }), { code: 'MULTI_AGENT_SCHEMA_UNSUPPORTED' });
  assert.throws(() => parseMultiAgentExecutionRequest({
    ...request,
    extra: 'unsupported'
  }), { code: 'MULTI_AGENT_REQUEST_INVALID' });
  assert.throws(() => parseMultiAgentExecutionRequest({
    ...request,
    budget: { ...request.budget, maxSteps: 9 }
  }), { code: 'MULTI_AGENT_REQUEST_INVALID' });
  assert.throws(() => parseMultiAgentExecutionRequest({
    ...request,
    runId: 'not-a-uuid'
  }), { code: 'MULTI_AGENT_REQUEST_INVALID' });
});

test('multi-agent lifecycle transitions cannot replay terminal runs or steps', () => {
  assert.doesNotThrow(() => assertMultiAgentRunTransition('RUNNING', 'WAITING_FOR_APPROVAL'));
  assert.throws(() => assertMultiAgentRunTransition('COMPLETED', 'RUNNING'), {
    code: 'MULTI_AGENT_INVALID_TRANSITION'
  });
  assert.doesNotThrow(() => assertMultiAgentStepTransition('RUNNING', 'COMPLETED'));
  assert.throws(() => assertMultiAgentStepTransition('COMPLETED', 'RUNNING'), {
    code: 'MULTI_AGENT_INVALID_TRANSITION'
  });
});

function createRequest() {
  return {
    schemaVersion: '1.0',
    runId: randomUUID(),
    requestId: 'multi-request',
    idempotencyKey: 'multi-idempotency-key',
    planVersion: '1.0',
    plan: {},
    deadline: new Date(Date.now() + 10_000).toISOString(),
    budget: {
      maxSteps: 1,
      maxDurationMs: 10_000,
      maxInputBytes: 1_024,
      maxOutputBytes: 1_024
    }
  };
}
