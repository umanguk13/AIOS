import test from 'node:test';
import assert from 'node:assert/strict';

import { DeterministicTestLLMProvider } from './providers/test.provider.js';

test('deterministic provider responses contain no credentials or authorization headers', async () => {
  const result = await new DeterministicTestLLMProvider().generate({
    requestId: 'security-test',
    userId: null,
    projectId: null,
    conversationId: null,
    messages: [{ role: 'user', content: 'safe input' }]
  });

  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('Authorization'), false);
  assert.equal(serialized.includes('API_KEY'), false);
  assert.equal(serialized.includes('password'), false);
});
