import test from 'node:test';
import assert from 'node:assert/strict';
import type { AgentCapability } from '../agents/agent.contract.js';
import {
  AgentAdapterExecutionError,
  DeterministicAgentExecutionAdapter
} from './agent-execution.adapter.js';

const capability: AgentCapability = {
  capabilityId: 'task.text.generation',
  operation: 'TEXT_GENERATION',
  inputSchema: { type: 'object', additionalProperties: true },
  outputSchema: { type: 'object', additionalProperties: true },
  requiredPermissions: [],
  limits: { maxInputBytes: 1024, maxOutputBytes: 1024, timeoutMs: 1000 },
  contractVersion: '1.0'
};

test('deterministic adapter only accepts configured inputs and returns configured output', async () => {
  const adapter = new DeterministicAgentExecutionAdapter([{
    agentId: 'agent-1',
    capabilityId: capability.capabilityId,
    input: { prompt: 'sample' },
    outcome: 'SUCCESS',
    output: { result: 'deterministic' }
  }]);

  adapter.validateCapability('agent-1', capability);
  adapter.validateInput('agent-1', capability, { prompt: 'sample' });
  assert.throws(() => adapter.validateInput('agent-1', capability, { prompt: 'other' }), {
    code: 'EXECUTION_REQUEST_INVALID'
  });
  assert.deepEqual(await adapter.execute({
    executionRef: 'execution-1',
    stepId: 'step-1',
    agentId: 'agent-1',
    capabilityId: capability.capabilityId,
    input: { prompt: 'sample' },
    signal: new AbortController().signal,
    deadline: new Date(Date.now() + 1000)
  }), { result: 'deterministic' });
});

test('deterministic adapter reports configured failures and confirms active cancellation', async () => {
  const failingAdapter = new DeterministicAgentExecutionAdapter([{
    agentId: 'agent-1',
    capabilityId: capability.capabilityId,
    input: { prompt: 'fail' },
    outcome: 'FAILURE',
    retryable: true,
    idempotent: true
  }]);
  await assert.rejects(failingAdapter.execute({
    executionRef: 'execution-fail',
    stepId: 'step-1',
    agentId: 'agent-1',
    capabilityId: capability.capabilityId,
    input: { prompt: 'fail' },
    signal: new AbortController().signal,
    deadline: new Date(Date.now() + 1000)
  }), (error: unknown) =>
    error instanceof AgentAdapterExecutionError && error.retryable && error.idempotent);

  const cancellableAdapter = new DeterministicAgentExecutionAdapter([{
    agentId: 'agent-1',
    capabilityId: capability.capabilityId,
    input: { prompt: 'wait' },
    outcome: 'SUCCESS',
    delayMs: 1000
  }]);
  const execution = cancellableAdapter.execute({
    executionRef: 'execution-cancel',
    stepId: 'step-1',
    agentId: 'agent-1',
    capabilityId: capability.capabilityId,
    input: { prompt: 'wait' },
    signal: new AbortController().signal,
    deadline: new Date(Date.now() + 2000)
  });
  assert.equal(await cancellableAdapter.cancel('execution-cancel', 'step-1'), true);
  await assert.rejects(execution, (error: unknown) =>
    error instanceof AgentAdapterExecutionError && error.code === 'DETERMINISTIC_CANCELLED');
  assert.equal(await cancellableAdapter.cancel('execution-cancel', 'step-1'), false);
});
