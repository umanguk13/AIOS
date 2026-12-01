import test from 'node:test';
import assert from 'node:assert/strict';
import { OrchestrationStateMachine } from './orchestration.contract.js';

test('orchestration state machine accepts the direct generation lifecycle', () => {
  const machine = new OrchestrationStateMachine();
  for (const state of [
    'VALIDATING', 'AUTHORIZING', 'LOADING_CONTEXT', 'RESOLVING_PROMPT',
    'RESOLVING_MODEL', 'EXECUTING_LLM', 'VALIDATING_RESPONSE', 'PERSISTING', 'COMPLETED'
  ] as const) machine.transition(state);
  assert.equal(machine.state, 'COMPLETED');
});

test('orchestration state machine accepts one explicit fallback and protects terminal states', () => {
  const machine = new OrchestrationStateMachine();
  for (const state of [
    'VALIDATING', 'AUTHORIZING', 'LOADING_CONTEXT', 'RESOLVING_PROMPT',
    'RESOLVING_MODEL', 'EXECUTING_LLM', 'FALLBACK_EXECUTION', 'VALIDATING_RESPONSE',
    'PERSISTING', 'COMPLETED'
  ] as const) machine.transition(state);
  assert.throws(() => machine.transition('FAILED'), /terminal state/);
});

test('orchestration state machine rejects skipped or unordered stages', () => {
  const machine = new OrchestrationStateMachine();
  assert.throws(() => machine.transition('EXECUTING_LLM'), /Invalid orchestration transition/);
  machine.transition('VALIDATING');
  assert.throws(() => machine.transition('LOADING_CONTEXT'), /Invalid orchestration transition/);
  machine.transition('FAILED');
  assert.throws(() => machine.transition('TIMEOUT'), /terminal state/);
});
