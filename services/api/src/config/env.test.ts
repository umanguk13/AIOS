import assert from 'node:assert/strict';
import test from 'node:test';
import { loadEnv } from './env.js';

const keys = [
  'TASK_UNDERSTANDING_LLM_ENABLED',
  'TASK_UNDERSTANDING_LLM_TIMEOUT_MS',
  'TASK_UNDERSTANDING_LIVE_EVALUATION_ENABLED',
  'AUTHORIZATION_AUDIT_RETENTION_DAYS',
  'OPENAI_MODEL',
  'OPENAI_DEFAULT_MODEL'
] as const;

function preserveEnvironment(): () => void {
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  return () => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

test('Task Understanding LLM configuration defaults disabled with a bounded timeout', () => {
  const restore = preserveEnvironment();
  try {
    for (const key of keys) delete process.env[key];
    const config = loadEnv().backend;
    assert.equal(config.taskUnderstandingLlmEnabled, false);
    assert.equal(config.taskUnderstandingLlmTimeoutMs, 10_000);
    assert.equal(config.taskUnderstandingLiveEvaluationEnabled, false);
  } finally {
    restore();
  }
});

test('authorization audit retention defaults to a bounded value', () => {
  const restore = preserveEnvironment();
  try {
    delete process.env.AUTHORIZATION_AUDIT_RETENTION_DAYS;
    assert.equal(loadEnv().backend.authorizationAuditRetentionDays, 365);
    process.env.AUTHORIZATION_AUDIT_RETENTION_DAYS = '3651';
    assert.throws(() => loadEnv(), /AUTHORIZATION_AUDIT_RETENTION_DAYS must not exceed 3650/);
  } finally {
    restore();
  }
});

test('OPENAI_MODEL takes precedence while preserving the legacy default-model setting', () => {
  const restore = preserveEnvironment();
  try {
    process.env.OPENAI_MODEL = 'gpt-6-luna';
    process.env.OPENAI_DEFAULT_MODEL = 'legacy-openai-model';
    assert.equal(loadEnv().backend.openaiDefaultModel, 'gpt-6-luna');

    process.env.OPENAI_MODEL = '';
    assert.equal(loadEnv().backend.openaiDefaultModel, 'legacy-openai-model');

    delete process.env.OPENAI_DEFAULT_MODEL;
    assert.equal(loadEnv().backend.openaiDefaultModel, '');
  } finally {
    restore();
  }
});

test('Task Understanding LLM configuration rejects invalid flags and unbounded timeouts', () => {
  const restore = preserveEnvironment();
  try {
    process.env.TASK_UNDERSTANDING_LLM_ENABLED = 'sometimes';
    assert.throws(() => loadEnv(), /TASK_UNDERSTANDING_LLM_ENABLED must be a boolean/);

    process.env.TASK_UNDERSTANDING_LLM_ENABLED = 'true';
    process.env.TASK_UNDERSTANDING_LLM_TIMEOUT_MS = '30001';
    assert.throws(() => loadEnv(), /TASK_UNDERSTANDING_LLM_TIMEOUT_MS must not exceed 30000/);
    process.env.TASK_UNDERSTANDING_LLM_TIMEOUT_MS = '0';
    assert.throws(() => loadEnv(), /must be a positive safe integer/);
    process.env.TASK_UNDERSTANDING_LLM_TIMEOUT_MS = '10000';
    process.env.TASK_UNDERSTANDING_LIVE_EVALUATION_ENABLED = 'sometimes';
    assert.throws(() => loadEnv(), /TASK_UNDERSTANDING_LIVE_EVALUATION_ENABLED must be a boolean/);
  } finally {
    restore();
  }
});
