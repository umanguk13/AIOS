import test from 'node:test';
import assert from 'node:assert/strict';
import { PromptError } from './prompt.errors.js';
import { promptVersionChecksum, renderPrompt, validatePromptTemplate } from './prompt.renderer.js';
import { DEFAULT_PROMPT_LIMITS, type PromptVersion } from './prompt.types.js';

function version(overrides: Partial<PromptVersion> = {}): PromptVersion {
  return {
    version: '1.0.0',
    status: 'active',
    variables: [{ name: 'name', type: 'string', required: true }],
    messages: [{ role: 'system', content: 'Hello, {{name}}.' }],
    ...overrides
  };
}

test('renders multiple typed variables, JSON, Unicode, and multiline content deterministically', () => {
  const definition = version({
    variables: [
      { name: 'name', type: 'string', required: true },
      { name: 'count', type: 'number', required: true },
      { name: 'enabled', type: 'boolean', required: true },
      { name: 'details', type: 'json', required: true }
    ],
    messages: [{ role: 'user', content: 'Hi {{name}}\nCount={{count}} enabled={{enabled}}\n{{details}}' }]
  });
  const first = renderPrompt('assistant.default', definition, { name: 'Zoë', count: 3, enabled: false, details: { z: 1, a: 'café' } }, DEFAULT_PROMPT_LIMITS);
  const second = renderPrompt('assistant.default', definition, { name: 'Zoë', count: 3, enabled: false, details: { a: 'café', z: 1 } }, DEFAULT_PROMPT_LIMITS);

  assert.deepEqual(first, second);
  assert.equal(first.messages[0].content, 'Hi Zoë\nCount=3 enabled=false\n{"a":"café","z":1}');
  assert.deepEqual(first.variablesUsed, ['name', 'count', 'enabled', 'details']);
});

test('rejects missing, wrongly typed, and unknown variables while allowing explicit empty values and optional defaults', () => {
  const definition = version({ variables: [
    { name: 'name', type: 'string', required: true },
    { name: 'optional', type: 'string', required: false, defaultValue: 'default' },
    { name: 'absent', type: 'string', required: false }
  ], messages: [{ role: 'user', content: '{{name}}/{{optional}}/{{absent}}' }] });

  assert.throws(() => renderPrompt('assistant.default', definition, {}, DEFAULT_PROMPT_LIMITS), (error: PromptError) => error.code === 'PROMPT_VARIABLE_MISSING');
  assert.throws(() => renderPrompt('assistant.default', definition, { name: 4 }, DEFAULT_PROMPT_LIMITS), (error: PromptError) => error.code === 'PROMPT_VARIABLE_INVALID');
  assert.throws(() => renderPrompt('assistant.default', definition, { name: '', extra: true }, DEFAULT_PROMPT_LIMITS), (error: PromptError) => error.code === 'PROMPT_UNKNOWN_VARIABLE');
  assert.equal(renderPrompt('assistant.default', definition, { name: '' }, DEFAULT_PROMPT_LIMITS).messages[0].content, '/default/');
});

test('runtime values containing template syntax remain literal and escaped template syntax is not evaluated', () => {
  const definition = version({
    variables: [{ name: 'value', type: 'string', required: true }],
    messages: [{ role: 'user', content: 'data={{value}} literal=\\{{value}}' }]
  });
  const result = renderPrompt('assistant.default', definition, { value: '{{otherVariable}}' }, DEFAULT_PROMPT_LIMITS);
  assert.equal(result.messages[0].content, 'data={{otherVariable}} literal={{value}}');
  assert.deepEqual(result.variablesUsed, ['value']);
});

test('malformed and undeclared template variables are rejected without executing expressions', () => {
  assert.throws(() => validatePromptTemplate({ role: 'system', content: '{{name' }, new Set(['name'])), (error: PromptError) => error.code === 'PROMPT_TEMPLATE_INVALID');
  assert.throws(() => validatePromptTemplate({ role: 'system', content: '{{other}}' }, new Set(['name'])), (error: PromptError) => error.code === 'PROMPT_TEMPLATE_INVALID');
  assert.throws(() => validatePromptTemplate({ role: 'system', content: '{{eval(1)}}' }, new Set(['name'])), (error: PromptError) => error.code === 'PROMPT_TEMPLATE_INVALID');
});

test('rendered output is bounded and checksums depend on definitions rather than runtime values', () => {
  const definition = version();
  const checksum = promptVersionChecksum(definition);
  assert.equal(promptVersionChecksum({ ...definition, metadata: { b: 2, a: 1 } }), promptVersionChecksum({ ...definition, metadata: { a: 1, b: 2 } }));
  assert.notEqual(checksum, promptVersionChecksum({ ...definition, messages: [{ role: 'system', content: 'Changed {{name}}.' }] }));
  assert.notEqual(checksum, promptVersionChecksum({ ...definition, variables: [{ name: 'name', type: 'string', required: false }] }));
  assert.notEqual(checksum, promptVersionChecksum({ ...definition, metadata: { purpose: 'different' } }));
  assert.equal(renderPrompt('assistant.default', definition, { name: 'first' }, DEFAULT_PROMPT_LIMITS).checksum, renderPrompt('assistant.default', definition, { name: 'second' }, DEFAULT_PROMPT_LIMITS).checksum);
  assert.throws(() => renderPrompt('assistant.default', definition, { name: 'A'.repeat(12) }, { ...DEFAULT_PROMPT_LIMITS, maxRenderedBytes: 4 }), (error: PromptError) => error.code === 'PROMPT_SIZE_LIMIT_EXCEEDED');
});