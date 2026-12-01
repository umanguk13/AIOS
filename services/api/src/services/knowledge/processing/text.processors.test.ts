import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../../../errors/app-error.js';
import type { DocumentProcessingInput, ProcessingLimits } from './processing.types.js';
import {
  CsvDocumentProcessor,
  JsonDocumentProcessor,
  MarkdownProcessor,
  PlainTextProcessor
} from './text.processors.js';

const limits: ProcessingLimits = {
  maxProcessingBytes: 4096,
  maxTextChars: 2048,
  maxChunks: 100,
  maxChunkChars: 256,
  chunkOverlapChars: 16,
  maxMetadataBytes: 4096,
  maxJsonDepth: 8,
  maxJsonArrayItems: 20,
  maxCsvRows: 20,
  maxCsvColumns: 8,
  timeoutMs: 1000
};

function input(contentType: string, content: string | Buffer, overrides: Partial<ProcessingLimits> = {}): DocumentProcessingInput {
  return {
    documentId: '00000000-0000-4000-8000-000000000001',
    documentVersionId: '00000000-0000-4000-8000-000000000002',
    ownerId: '00000000-0000-4000-8000-000000000003',
    scope: 'USER',
    title: 'Processor test',
    contentType,
    contentHash: '0'.repeat(64),
    content: Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8'),
    limits: { ...limits, ...overrides }
  };
}

function assertCode(operation: Promise<unknown>, code: string): Promise<void> {
  return assert.rejects(operation, (error: unknown) => error instanceof AppError && error.code === code);
}

test('plain text normalizes line endings and Unicode deterministically', async () => {
  const processor = new PlainTextProcessor();
  const first = await processor.process(input('text/plain', 'Cafe\u0301\r\n\r\nA second paragraph.'));
  const second = await processor.process(input('text/plain', 'Café\n\nA second paragraph.'));

  assert.equal(first.text, 'Café\n\nA second paragraph.');
  assert.equal(first.contentHash, second.contentHash);
  assert.deepEqual(first.structure.map((unit) => unit.paragraphRange), [{ start: 1, end: 1 }, { start: 2, end: 2 }]);
});

test('markdown preserves heading paths, lists, and fenced code as structure', async () => {
  const result = await new MarkdownProcessor().process(input(
    'text/markdown',
    '# Guide\n\nIntro paragraph.\n\n## Details\n- first\n- second\n\n```ts\nconst value = 1;\n```'
  ));

  assert.deepEqual(result.structure.map((unit) => unit.section), ['heading', undefined, 'heading', undefined, 'code-block']);
  assert.deepEqual(result.structure[3]?.headingPath, ['Guide', 'Details']);
  assert.match(result.structure[4]?.content ?? '', /const value = 1;/);
});

test('JSON sorts keys and records stable JSON paths', async () => {
  const processor = new JsonDocumentProcessor();
  const first = await processor.process(input('application/json', '{"z":2,"a":{"value":1}}'));
  const second = await processor.process(input('application/json', '{ "a": { "value": 1 }, "z": 2 }'));

  assert.equal(first.text, 'root.a.value: 1\n\nroot.z: 2');
  assert.equal(first.contentHash, second.contentHash);
  assert.deepEqual(first.structure.map((unit) => unit.jsonPath), ['root.a.value', 'root.z']);
});

test('CSV parses quoted delimiters and multiline fields without evaluating cell content', async () => {
  const result = await new CsvDocumentProcessor().process(input(
    'text/csv',
    'name,notes\nAda,"first line, second line"\nLin,"line one\nline two"\n=1+1,literal'
  ));

  assert.equal(result.structure.length, 3);
  assert.equal(result.structure[0]?.content, 'name: Ada | notes: first line, second line');
  assert.equal(result.structure[1]?.content, 'name: Lin | notes: line one\nline two');
  assert.match(result.structure[2]?.content ?? '', /name: =1\+1/);
  assert.deepEqual(result.structure[2]?.rowRange, { start: 4, end: 4 });
});

test('processors reject malformed, invalid UTF-8, empty, and over-limit documents', async () => {
  await assertCode(new JsonDocumentProcessor().process(input('application/json', '{bad}')), 'KNOWLEDGE_PROCESSING_INVALID_CONTENT');
  await assertCode(new CsvDocumentProcessor().process(input('text/csv', 'name,value\nAda,"unterminated')), 'KNOWLEDGE_PROCESSING_INVALID_CONTENT');
  await assertCode(new PlainTextProcessor().process(input('text/plain', Buffer.from([0xff, 0xfe]))), 'KNOWLEDGE_PROCESSING_INVALID_CONTENT');
  await assertCode(new PlainTextProcessor().process(input('text/plain', ' \n\t ')), 'KNOWLEDGE_DOCUMENT_EMPTY');
  await assertCode(new JsonDocumentProcessor().process(input('application/json', '{"a":{"b":{"c":1}}}', { maxJsonDepth: 1 })), 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED');
  await assertCode(new CsvDocumentProcessor().process(input('text/csv', 'name,value\nAda,1\nLin,2', { maxCsvRows: 2 })), 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED');
  await assertCode(new PlainTextProcessor().process(input('text/plain', 'late', { deadlineAt: Date.now() - 1 })), 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED');
});
