import assert from 'node:assert/strict';
import test from 'node:test';
import type { LLMRequest, LLMResponse } from '../llm/llm.types.js';
import { loadEnv } from '../../config/env.js';
import { createConfiguredTaskUnderstandingService } from './orchestrator.factory.js';

const validOutput = {
  intent: 'CONVERSATION',
  entities: [],
  constraints: [],
  contextReferences: [],
  requestedOutcome: { value: null, provenance: 'UNKNOWN', evidence: null },
  suggestedCapability: 'LLM',
  clarificationRequired: false,
  clarificationQuestions: [],
  riskClassification: 'LOW',
  confidence: null
};

test('provider feature flag is explicit: disabled uses deterministic service without LLM calls', async () => {
  const previous = process.env.TASK_UNDERSTANDING_LLM_ENABLED;
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.TASK_UNDERSTANDING_LLM_ENABLED = 'false';
  process.env.OPENAI_API_KEY = 'synthetic-not-a-credential';
  try {
    const config = loadEnv();
    let calls = 0;
    const service = createConfiguredTaskUnderstandingService(config, {
      generate: async () => {
        calls += 1;
        throw new Error('disabled provider must not be called');
      }
    });
    const result = await service.understand({
      requestId: 'flag-disabled',
      content: 'What time is it?',
      timeoutMs: 1000
    });
    assert.equal(result.understandingMethod, 'DETERMINISTIC');
    assert.equal(calls, 0);
  } finally {
    if (previous === undefined) delete process.env.TASK_UNDERSTANDING_LLM_ENABLED;
    else process.env.TASK_UNDERSTANDING_LLM_ENABLED = previous;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

test('enabled provider uses the existing LLM boundary and caps timeout to configured maximum', async () => {
  const previousEnabled = process.env.TASK_UNDERSTANDING_LLM_ENABLED;
  const previousTimeout = process.env.TASK_UNDERSTANDING_LLM_TIMEOUT_MS;
  process.env.TASK_UNDERSTANDING_LLM_ENABLED = 'true';
  process.env.TASK_UNDERSTANDING_LLM_TIMEOUT_MS = '2500';
  try {
    const config = loadEnv();
    let captured: LLMRequest | undefined;
    const service = createConfiguredTaskUnderstandingService(config, {
      generate: async (request: LLMRequest): Promise<LLMResponse> => {
        captured = request;
        return {
          requestId: request.requestId,
          provider: 'test',
          model: 'deterministic-test',
          content: JSON.stringify(validOutput),
          finishReason: 'stop',
          latencyMs: 2
        };
      }
    });

    test('enabled provider failure with incomplete configuration safely falls back', async () => {
      const previousEnabled = process.env.TASK_UNDERSTANDING_LLM_ENABLED;
      process.env.TASK_UNDERSTANDING_LLM_ENABLED = 'true';
      try {
        const config = loadEnv();
        const service = createConfiguredTaskUnderstandingService(config, {
          generate: async () => { throw new Error('synthetic unavailable provider'); }
        });
        const result = await service.understand({
          requestId: 'flag-enabled-unavailable',
          content: 'What time is it?',
          timeoutMs: 1000
        });
        assert.equal(result.understandingMethod, 'DETERMINISTIC_FALLBACK');
        assert.ok(result.warnings.includes('MODEL_PROVIDER_ERROR'));
        assert.equal(result.clarificationRequired, true);
      } finally {
        if (previousEnabled === undefined) delete process.env.TASK_UNDERSTANDING_LLM_ENABLED;
        else process.env.TASK_UNDERSTANDING_LLM_ENABLED = previousEnabled;
      }
    });
    const result = await service.understand({
      requestId: 'flag-enabled',
      content: 'What time is it?',
      timeoutMs: 9000
    });
    assert.equal(result.understandingMethod, 'MODEL_ASSISTED');
    assert.equal(result.confidence, null);
    assert.equal(captured?.operation, 'task-understanding');
    assert.equal(captured?.requestId, 'flag-enabled');
    assert.equal(captured?.timeoutMs, 2500);
  } finally {
    if (previousEnabled === undefined) delete process.env.TASK_UNDERSTANDING_LLM_ENABLED;
    else process.env.TASK_UNDERSTANDING_LLM_ENABLED = previousEnabled;
    if (previousTimeout === undefined) delete process.env.TASK_UNDERSTANDING_LLM_TIMEOUT_MS;
    else process.env.TASK_UNDERSTANDING_LLM_TIMEOUT_MS = previousTimeout;
  }
});
