import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PromptError } from './prompt.errors.js';
import { loadPromptDirectory } from './prompt.loader.js';
import type { PromptDefinition } from './prompt.types.js';

function sample(id = 'assistant.default'): PromptDefinition {
  return {
    id,
    name: 'Loader Test',
    enabled: true,
    variables: [],
    activeVersion: '1.0.0',
    versions: [{ version: '1.0.0', status: 'active', variables: [], messages: [{ role: 'system', content: 'ready' }] }]
  };
}

function withTempRoot(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'aios-prompts-'));
  try { run(root); }
  finally { rmSync(root, { recursive: true, force: true }); }
}

function assertPromptCode(code: string) {
  return (error: PromptError) => error.code === code;
}

test('loader discovers nested JSON prompts, validates, hashes, and registers the complete catalog', () => {
  withTempRoot((root) => {
    const nested = join(root, 'system');
    mkdirSync(nested);
    writeFileSync(join(nested, 'assistant.json'), JSON.stringify(sample()), 'utf8');
    const manager = loadPromptDirectory(root);
    assert.deepEqual(manager.list().map((prompt) => prompt.id), ['assistant.default']);
    assert.match(manager.getActiveVersion('assistant.default').checksum ?? '', /^[a-f0-9]{64}$/);
  });
});

test('loader fails closed on malformed JSON, invalid schemas, duplicate IDs, and empty roots', () => {
  withTempRoot((root) => {
    writeFileSync(join(root, 'broken.json'), '{', 'utf8');
    assert.throws(() => loadPromptDirectory(root), assertPromptCode('PROMPT_LOAD_FAILED'));
  });
  withTempRoot((root) => {
    writeFileSync(join(root, 'bad.json'), JSON.stringify({ ...sample(), id: '../outside' }), 'utf8');
    assert.throws(() => loadPromptDirectory(root), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  });
  withTempRoot((root) => {
    writeFileSync(join(root, 'one.json'), JSON.stringify(sample()), 'utf8');
    writeFileSync(join(root, 'two.json'), JSON.stringify(sample()), 'utf8');
    assert.throws(() => loadPromptDirectory(root), assertPromptCode('PROMPT_SCHEMA_INVALID'));
  });
  withTempRoot((root) => assert.throws(() => loadPromptDirectory(root), assertPromptCode('PROMPT_LOAD_FAILED')));
});

test('loader enforces file size and configured roots without exposing filesystem details', () => {
  withTempRoot((root) => {
    writeFileSync(join(root, 'large.json'), JSON.stringify(sample()), 'utf8');
    assert.throws(
      () => loadPromptDirectory(root, { maxDefinitionBytes: 8, maxMessageBytes: 100, maxVariables: 5, maxRenderedBytes: 100 }),
      assertPromptCode('PROMPT_SIZE_LIMIT_EXCEEDED')
    );
  });
  assert.throws(() => loadPromptDirectory(join(tmpdir(), 'missing-aios-prompt-root')), assertPromptCode('PROMPT_PATH_INVALID'));
});

test('loader rejects symlink traversal when the runtime permits test symlinks', (context) => {
  withTempRoot((root) => {
    const outside = mkdtempSync(join(tmpdir(), 'aios-prompts-outside-'));
    try {
      writeFileSync(join(outside, 'outside.json'), JSON.stringify(sample('shared.outside')), 'utf8');
      try { symlinkSync(outside, join(root, 'linked'), 'junction'); }
      catch { context.skip('Symlink creation is unavailable in this Windows environment.'); return; }
      assert.throws(() => loadPromptDirectory(root), assertPromptCode('PROMPT_PATH_INVALID'));
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});
