import test from 'node:test';
import assert from 'node:assert/strict';

import { AuthenticationError } from 'openai';
import type { Response } from 'openai/resources/responses/responses.js';

import { LLMError } from '../llm.errors.js';
import type { LLMRequest } from '../llm.types.js';
import { OpenAIProvider, type OpenAIResponsesClient } from './openai.provider.js';

const config = {
  apiKey: 'test-only-key',
  defaultModel: 'default-model',
  requestTimeoutMs: 1000,
  maxRetries: 0
};

const request: LLMRequest = {
  requestId: 'openai-test-1',
  userId: null,
  projectId: null,
  conversationId: null,
  messages: [
    { role: 'system', content: 'Be concise.' },
    { role: 'user', content: 'Hello' }
  ],
  parameters: { temperature: 0.2, maxTokens: 42, topP: 0.8 }
};

function response(overrides: Partial<Response> = {}): Response {
  return {
    id: 'resp_test',
    model: 'selected-model',
    output_text: 'Hello from OpenAI',
    status: 'completed',
    incomplete_details: null,
    usage: { input_tokens: 5, output_tokens: 4, total_tokens: 9 },
    ...overrides
  } as Response;
}

test('OpenAI provider maps normalized messages and Responses API parameters', async () => {
  let body: Record<string, unknown> | undefined;
  const client = {
    responses: {
      create: async (requestBody: Record<string, unknown>) => {
        body = requestBody;
        return response();
      }
    }
  } as unknown as OpenAIResponsesClient;

  const result = await new OpenAIProvider(config, client).generate(request);

  assert.equal(body?.model, 'default-model');
  assert.equal(body?.instructions, 'Be concise.');
  assert.deepEqual(body?.input, [{ role: 'user', content: 'Hello' }]);
  assert.equal(body?.temperature, 0.2);
  assert.equal(body?.max_output_tokens, 42);
  assert.equal(body?.top_p, 0.8);
  assert.equal(body?.store, false);
  assert.equal(result.provider, 'openai');
  assert.equal(result.model, 'selected-model');
  assert.equal(result.content, 'Hello from OpenAI');
  assert.deepEqual(result.usage, { inputTokens: 5, outputTokens: 4, totalTokens: 9 });
  assert.equal(result.finishReason, 'stop');
  assert.equal(result.requestId, request.requestId);
  assert.ok(result.latencyMs >= 0);
});

test('OpenAI provider gives request model precedence and rejects unsupported stop sequences', async () => {
  let selectedModel = '';
  const client = {
    responses: {
      create: async (body: Record<string, unknown>) => {
        selectedModel = String(body.model);
        return response();
      }
    }
  } as unknown as OpenAIResponsesClient;

  await new OpenAIProvider(config, client).generate({ ...request, model: 'request-model' });
  assert.equal(selectedModel, 'request-model');

  await assert.rejects(
    () => new OpenAIProvider(config, client).generate({ ...request, parameters: { stopSequences: ['END'] } }),
    (error: LLMError) => error.code === 'LLM_INVALID_REQUEST'
  );
});

test('OpenAI provider propagates the orchestration signal and remaining deadline', async () => {
  let requestOptions: Record<string, unknown> | undefined;
  const client = {
    responses: {
      create: async (_body: Record<string, unknown>, options: Record<string, unknown>) => {
        requestOptions = options;
        return response();
      }
    }
  } as unknown as OpenAIResponsesClient;
  const signal = new AbortController().signal;
  await new OpenAIProvider(config, client).generate({ ...request, signal, timeoutMs: 250 });
  assert.equal(requestOptions?.signal, signal);
  assert.equal(requestOptions?.timeout, 250);
});

test('OpenAI provider sanitizes missing credentials, invalid responses, and auth failures', async () => {
  await assert.rejects(
    () => new OpenAIProvider({ ...config, apiKey: '' }).generate(request),
    (error: LLMError) => error.code === 'LLM_AUTHENTICATION_ERROR' && !error.message.includes('test-only-key')
  );

  const invalidClient = { responses: { create: async () => response({ output_text: '' }) } } as unknown as OpenAIResponsesClient;
  await assert.rejects(
    () => new OpenAIProvider(config, invalidClient).generate(request),
    (error: LLMError) => error.code === 'LLM_RESPONSE_INVALID'
  );

  const authClient = {
    responses: {
      create: async () => { throw new AuthenticationError(401, {}, 'unauthorized', new Headers()); }
    }
  } as unknown as OpenAIResponsesClient;
  await assert.rejects(
    () => new OpenAIProvider(config, authClient).generate(request),
    (error: LLMError) => error.code === 'LLM_AUTHENTICATION_ERROR' && !error.message.includes('unauthorized')
  );
});
