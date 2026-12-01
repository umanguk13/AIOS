import test from 'node:test';
import assert from 'node:assert/strict';
import { LLMProviderRegistry } from '../llm/llm.registry.js';
import { LLMService } from '../llm/llm.service.js';
import { DeterministicTestLLMProvider } from '../llm/providers/test.provider.js';
import { PromptError } from './prompt.errors.js';
import { PromptManager } from './prompt.manager.js';
import { PromptRegistry } from './prompt.registry.js';
import type { PromptDefinition } from './prompt.types.js';
import type { Logger, LogFields } from '../../logging/logger.js';

const codingPrompt: PromptDefinition = {
  id: 'coding.default',
  name: 'Coding Prompt',
  category: 'coding',
  enabled: true,
  variables: [
    { name: 'language', type: 'string', required: true },
    { name: 'task', type: 'string', required: true }
  ],
  activeVersion: '1.0.0',
  versions: [{
    version: '1.0.0',
    status: 'active',
    variables: [
      { name: 'language', type: 'string', required: true },
      { name: 'task', type: 'string', required: true }
    ],
    messages: [
      { role: 'system', content: 'Answer in {{language}}.' },
      { role: 'user', content: '{{task}}' }
    ],
    metadata: { purpose: 'coding assistance' }
  }]
};

test('generateFromPrompt renders normalized messages and preserves prompt identity through routing and provider response', async () => {
  const registry = new LLMProviderRegistry();
  registry.register(new DeterministicTestLLMProvider());
  const promptManager = new PromptManager(new PromptRegistry());
  promptManager.register(codingPrompt);
  const routeLogs: LogFields[] = [];
  const logger: Logger = {
    debug: () => undefined,
    info: (_message, fields) => { if (fields) routeLogs.push(fields); },
    warn: () => undefined,
    error: () => undefined
  };
  const service = new LLMService(registry, 'test', 'test-model', undefined, undefined, logger, promptManager);
  const result = await service.generateFromPrompt({
    promptId: 'coding.default',
    requestId: 'prompt-integration-1',
    operation: 'coding',
    variables: { language: 'TypeScript', task: 'Implement a Fibonacci function.' }
  });

  assert.equal(result.requestId, 'prompt-integration-1');
  assert.equal(result.provider, 'test');
  assert.equal(result.content, 'Test provider response: Implement a Fibonacci function.');
  assert.equal(result.metadata?.promptId, 'coding.default');
  assert.equal(result.metadata?.promptVersion, '1.0.0');
  assert.match(String(result.metadata?.promptChecksum), /^[a-f0-9]{64}$/);
  assert.equal(result.metadata?.routingRuleId, 'default');
  assert.equal(routeLogs[0].promptId, 'coding.default');
  assert.doesNotMatch(JSON.stringify(routeLogs), /TypeScript|Fibonacci|Implement/);
});

test('prompt manager resolves active and explicit versions and refuses disabled or archived prompts', () => {
  const manager = new PromptManager();
  manager.register({
    ...codingPrompt,
    versions: [
      codingPrompt.versions[0],
      { version: '0.9.0', status: 'archived', variables: [], messages: [{ role: 'system', content: 'old' }] }
    ]
  });
  assert.equal(manager.render('coding.default', { language: 'Go', task: 'Build' }).version, '1.0.0');
  assert.equal(manager.render('coding.default', { language: 'Rust', task: 'Review' }, '1.0.0').messages[0].content, 'Answer in Rust.');
  assert.throws(() => manager.render('coding.default', {}, '0.9.0'), (error: PromptError) => error.code === 'PROMPT_VERSION_ARCHIVED');
  assert.throws(() => manager.render('missing.prompt'), (error: PromptError) => error.code === 'PROMPT_NOT_FOUND');

  manager.register({ ...codingPrompt, id: 'coding.disabled', enabled: false });
  assert.throws(() => manager.render('coding.disabled'), (error: PromptError) => error.code === 'PROMPT_DISABLED');
});
