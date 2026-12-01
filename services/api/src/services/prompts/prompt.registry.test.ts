import test from 'node:test';
import assert from 'node:assert/strict';
import { PromptError } from './prompt.errors.js';
import { PromptRegistry } from './prompt.registry.js';
import type { PromptDefinition } from './prompt.types.js';

function definition(overrides: Partial<PromptDefinition> = {}): PromptDefinition {
  return {
    id: 'assistant.default',
    name: 'Default Assistant',
    category: 'assistant',
    variables: [{ name: 'userName', type: 'string', required: false, defaultValue: '' }],
    enabled: true,
    activeVersion: '1.0.0',
    versions: [{
      version: '1.0.0',
      status: 'active',
      variables: [{ name: 'userName', type: 'string', required: false, defaultValue: '' }],
      messages: [{ role: 'system', content: 'Hello {{userName}}' }]
    }],
    ...overrides
  };
}

function assertPromptCode(code: string) {
  return (error: PromptError) => error.code === code;
}

test('registry registers, retrieves, lists, and isolates stable prompt definitions', () => {
  const registry = new PromptRegistry();
  const input = definition();
  const registered = registry.register(input);
  input.versions[0].messages[0].content = 'mutated';
  registered.versions[0].messages[0].content = 'also mutated';

  assert.equal(registry.has('assistant.default'), true);
  assert.equal(registry.get('assistant.default').versions[0].messages[0].content, 'Hello {{userName}}');
  assert.equal(registry.list().length, 1);
  assert.match(registry.getVersion('assistant.default', '1.0.0').checksum ?? '', /^[a-f0-9]{64}$/);
  assert.throws(() => registry.register(definition()), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  assert.throws(() => registry.get('missing.prompt'), assertPromptCode('PROMPT_NOT_FOUND'));
});

test('registry supports explicit version retrieval and controlled activation', () => {
  const registry = new PromptRegistry();
  registry.register(definition());
  registry.addVersion('assistant.default', {
    version: '1.1.0',
    status: 'draft',
    variables: [{ name: 'userName', type: 'string', required: false, defaultValue: '' }],
    messages: [{ role: 'system', content: 'Welcome {{userName}}' }]
  });
  const checksumBeforeActivation = registry.getVersion('assistant.default', '1.1.0').checksum;
  registry.activateVersion('assistant.default', '1.1.0');

  assert.equal(registry.getActiveVersion('assistant.default').version, '1.1.0');
  assert.equal(registry.getVersion('assistant.default', '1.0.0').status, 'deprecated');
  assert.equal(registry.getVersion('assistant.default', '1.1.0').checksum, checksumBeforeActivation);
  assert.throws(() => registry.activateVersion('assistant.default', '1.0.0'), assertPromptCode('PROMPT_VERSION_DEPRECATED'));
  assert.throws(() => registry.getVersion('assistant.default', '9.0.0'), assertPromptCode('PROMPT_VERSION_NOT_FOUND'));
  assert.throws(() => registry.addVersion('assistant.default', registry.getVersion('assistant.default', '1.1.0')), assertPromptCode('PROMPT_SCHEMA_INVALID'));
});

test('disabled prompts and prompts without an active version return normalized errors', () => {
  const registry = new PromptRegistry();
  registry.register(definition({ enabled: false }));
  assert.throws(() => registry.getActiveVersion('assistant.default'), assertPromptCode('PROMPT_DISABLED'));

  const noActive = new PromptRegistry();
  noActive.register(definition({ activeVersion: undefined, versions: [{ ...definition().versions[0], status: 'draft' }] }));
  assert.throws(() => noActive.getActiveVersion('assistant.default'), assertPromptCode('PROMPT_NO_ACTIVE_VERSION'));
});

test('registry rejects invalid IDs, duplicate versions, multiple active versions, invalid templates, and secret metadata', () => {
  const registry = new PromptRegistry();
  assert.throws(() => registry.register(definition({ id: '../unsafe' })), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  assert.throws(() => registry.register(definition({ versions: [definition().versions[0], definition().versions[0]] })), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  assert.throws(() => registry.register(definition({ versions: [definition().versions[0], { ...definition().versions[0], version: '2.0.0' }] })), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  assert.throws(() => registry.register(definition({ metadata: { apiKey: 'never' } })), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  assert.throws(() => registry.register(definition({ versions: [{ ...definition().versions[0], messages: [{ role: 'tool' as never, content: 'bad' }] }] })), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  assert.throws(() => registry.register(definition({ versions: [{ ...definition().versions[0], messages: [{ role: 'system', content: '{{undeclared}}' }] }] })), assertPromptCode('PROMPT_TEMPLATE_INVALID'));
});

test('archived versions cannot be activated and active checksums reject tampering', () => {
  const registry = new PromptRegistry();
  const archived = definition({
    activeVersion: '1.0.0',
    versions: [
      definition().versions[0],
      { version: '2.0.0', status: 'archived', variables: [], messages: [{ role: 'system', content: 'archived' }] }
    ]
  });
  registry.register(archived);
  assert.throws(() => registry.activateVersion('assistant.default', '2.0.0'), assertPromptCode('PROMPT_VERSION_ARCHIVED'));
  assert.throws(() => registry.register(definition({ versions: [{ ...definition().versions[0], checksum: '0'.repeat(64) }] })), assertPromptCode('PROMPT_SCHEMA_INVALID'));
});

test('registry rejects cyclic and non-plain metadata safely', () => {
  const registry = new PromptRegistry();
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.throws(() => registry.register(definition({ metadata: cyclic })), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  assert.throws(() => registry.register(definition({ metadata: { date: new Date() } })), assertPromptCode('PROMPT_SCHEMA_INVALID'));
});
