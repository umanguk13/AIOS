import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { AppError } from '../../../errors/app-error.js';
import type { NormalizedDocument, ProcessingLimits } from './processing.types.js';
import { DeterministicKnowledgeChunker } from './deterministic.chunker.js';

const limits: ProcessingLimits = {
  maxProcessingBytes: 4096,
  maxTextChars: 2048,
  maxChunks: 100,
  maxChunkChars: 20,
  chunkOverlapChars: 5,
  maxMetadataBytes: 4096,
  maxJsonDepth: 8,
  maxJsonArrayItems: 20,
  maxCsvRows: 20,
  maxCsvColumns: 8,
  timeoutMs: 1000
};

function document(content: string): NormalizedDocument {
  return {
    documentId: '00000000-0000-4000-8000-000000000001',
    documentVersionId: '00000000-0000-4000-8000-000000000002',
    ownerId: '00000000-0000-4000-8000-000000000003',
    scope: 'USER',
    contentType: 'text/plain',
    title: 'Chunk test',
    text: content,
    contentHash: createHash('sha256').update(content).digest('hex'),
    metadata: {},
    structure: [{ content, paragraphRange: { start: 1, end: 1 } }]
  };
}

test('chunking is deterministic, bounded, hashed, and includes overlap across split boundaries', () => {
  const chunker = new DeterministicKnowledgeChunker();
  const source = document('alpha beta gamma delta epsilon zeta eta theta');
  const first = chunker.chunk(source, limits);
  const second = chunker.chunk(source, limits);

  assert.deepEqual(first, second);
  assert.ok(first.length > 1);
  for (const [index, chunk] of first.entries()) {
    assert.equal(chunk.sequence, index + 1);
    assert.ok(chunk.content.length <= limits.maxChunkChars);
    assert.equal(chunk.charCount, chunk.content.length);
    assert.equal(chunk.tokenEstimate, Math.ceil(chunk.content.length / 4));
    assert.equal(chunk.contentHash, createHash('sha256').update(chunk.content).digest('hex'));
  }
  assert.ok(first.slice(1).some((chunk) => chunk.content.startsWith('beta') || chunk.content.startsWith('delta') || chunk.content.startsWith('epsilon')));
});

test('chunk metadata preserves heading context without overlap crossing heading boundaries', () => {
  const source = document('First heading content. Second heading content.');
  source.structure = [
    { content: 'First heading content.', headingPath: ['First'], section: 'paragraph' },
    { content: 'Second heading content.', headingPath: ['Second'], section: 'paragraph' }
  ];
  const chunks = new DeterministicKnowledgeChunker().chunk(source, { ...limits, maxChunkChars: 24 });

  assert.equal(chunks[0]?.metadata.headingPath instanceof Array, true);
  assert.equal(chunks[1]?.metadata.headingPath instanceof Array, true);
  assert.equal((chunks[0]?.metadata.headingPath as string[])[0], 'First');
  assert.equal((chunks[1]?.metadata.headingPath as string[])[0], 'Second');
  assert.equal(chunks[1]?.content.startsWith('First'), false);
});

test('chunking rejects empty input and configured chunk-count overflow', () => {
  const chunker = new DeterministicKnowledgeChunker();
  const empty = document('');
  assert.throws(() => chunker.chunk(empty, limits), (error: unknown) => error instanceof AppError && error.code === 'KNOWLEDGE_DOCUMENT_EMPTY');
  assert.throws(
    () => chunker.chunk(document('one two three four five six seven eight nine ten'), { ...limits, maxChunks: 1 }),
    (error: unknown) => error instanceof AppError && error.code === 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED'
  );
  assert.throws(
    () => chunker.chunk(document('bounded input'), { ...limits, deadlineAt: Date.now() - 1 }),
    (error: unknown) => error instanceof AppError && error.code === 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED'
  );
});
