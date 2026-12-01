import test from 'node:test';
import assert from 'node:assert/strict';

import { AuthenticationError } from '@anthropic-ai/sdk';
import type { Message } from '@anthropic-ai/sdk/resources/messages/messages.js';

import { LLMError } from '../llm.errors.js';
import type { LLMRequest } from '../llm.types.js';
import { AnthropicProvider, type AnthropicMessagesClient } from './anthropic.provider.js';

const config = { apiKey: 'test-only-key', defaultModel: 'claude-test', defaultMaxTokens: 128, requestTimeoutMs: 1000, maxRetries: 0 };
const request: LLMRequest = {
  requestId: 'anthropic-test-1', userId: null, projectId: null, conversationId: null,
  messages: [{ role: 'system', content: 'Be concise.' }, { role: 'user', content: 'Hello' }],
  parameters: { maxTokens: 64, temperature: 0.2, topP: 0.8, stopSequences: ['END'] }
};

function response(overrides: Partial<Message> = {}): Message {
  return {
    id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-selected',
    content: [{ type: 'text', text: 'Hello from Claude' }], stop_reason: 'end_turn', stop_sequence: null,
    usage: { input_tokens: 5, output_tokens: 4, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, cache_creation: null, server_tool_use: null, service_tier: null, output_tokens_details: null },
    container: null, diagnostics: null, stop_details: null,
    ...overrides
  } as Message;
}

test('Anthropic provider maps system/messages and normalizes response', async () => {
  let body: Record<string, unknown> | undefined;
  const client = { messages: { create: async (requestBody: Record<string, unknown>) => { body = requestBody; return response(); } } } as unknown as AnthropicMessagesClient;
  const result = await new AnthropicProvider(config, client).generate(request);

  assert.equal(body?.model, 'claude-test');
  assert.equal(body?.system, 'Be concise.');
  assert.deepEqual(body?.messages, [{ role: 'user', content: 'Hello' }]);
  assert.equal(body?.max_tokens, 64);
  assert.equal(body?.stop_sequences instanceof Array, true);
  assert.equal(result.provider, 'anthropic');
  assert.equal(result.content, 'Hello from Claude');
  assert.equal(result.finishReason, 'stop');
  assert.deepEqual(result.usage, { inputTokens: 5, outputTokens: 4, totalTokens: 9 });
  assert.equal(result.requestId, request.requestId);
});

test('Anthropic provider uses configured max tokens and sanitizes errors', async () => {
  let maxTokens = 0;
  const client = { messages: { create: async (body: Record<string, unknown>) => { maxTokens = Number(body.max_tokens); return response(); } } } as unknown as AnthropicMessagesClient;
  await new AnthropicProvider({ ...config, defaultMaxTokens: 77 }, client).generate({ ...request, parameters: undefined });
  assert.equal(maxTokens, 77);

  await assert.rejects(() => new AnthropicProvider({ ...config, apiKey: '' }).generate(request), (error: LLMError) => error.code === 'LLM_AUTHENTICATION_ERROR');
  const authClient = { messages: { create: async () => { throw new AuthenticationError(401, {}, 'unauthorized', new Headers()); } } } as unknown as AnthropicMessagesClient;
  await assert.rejects(() => new AnthropicProvider(config, authClient).generate(request), (error: LLMError) => error.code === 'LLM_AUTHENTICATION_ERROR' && !error.message.includes('unauthorized'));
});
