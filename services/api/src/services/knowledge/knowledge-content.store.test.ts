import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AppError } from '../../errors/app-error.js';
import { LocalKnowledgeContentStore } from './knowledge-content.store.js';

const REFERENCE = '00000000-0000-4000-8000-000000000001';

test('local content store writes, reads, checks, and deletes opaque references', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'aios-knowledge-store-'));
  const store = new LocalKnowledgeContentStore(root);
  const bytes = Buffer.from('Private text content.', 'utf8');

  try {
    await store.put(REFERENCE, bytes);
    assert.equal(await store.exists(REFERENCE), true);
    assert.deepEqual(await store.get(REFERENCE), bytes);
    await store.delete(REFERENCE);
    assert.equal(await store.exists(REFERENCE), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('local content store rejects path-like references and preserves an existing blob', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'aios-knowledge-store-'));
  const store = new LocalKnowledgeContentStore(root);
  const bytes = Buffer.from('Original content.', 'utf8');

  try {
    await store.put(REFERENCE, bytes);
    await assert.rejects(
      () => store.put('../../outside', Buffer.from('replacement')),
      (error: unknown) => error instanceof AppError && error.code === 'KNOWLEDGE_INVALID_INPUT'
    );
    await assert.rejects(
      () => store.put(REFERENCE, Buffer.from('replacement')),
      (error: unknown) => error instanceof AppError && error.code === 'KNOWLEDGE_STORAGE_FAILED'
    );
    assert.deepEqual(await store.get(REFERENCE), bytes);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
