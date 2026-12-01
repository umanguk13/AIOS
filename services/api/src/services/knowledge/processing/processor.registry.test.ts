import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../../../errors/app-error.js';
import { KnowledgeDocumentProcessorRegistry } from './processor.registry.js';
import { CsvDocumentProcessor, JsonDocumentProcessor, MarkdownProcessor, PlainTextProcessor } from './text.processors.js';

test('processor registry resolves only the statically registered supported formats', () => {
  const registry = new KnowledgeDocumentProcessorRegistry();
  const processors = [
    new PlainTextProcessor(),
    new MarkdownProcessor(),
    new JsonDocumentProcessor(),
    new CsvDocumentProcessor()
  ];
  processors.forEach((processor) => registry.register(processor));

  assert.deepEqual(registry.listSupportedTypes(), ['application/json', 'text/csv', 'text/markdown', 'text/plain']);
  assert.equal(registry.resolve(' TEXT/PLAIN; charset=utf-8 '), processors[0]);
  assert.throws(
    () => registry.resolve('application/pdf'),
    (error: unknown) => error instanceof AppError && error.code === 'KNOWLEDGE_PROCESSING_UNSUPPORTED_TYPE'
  );
  assert.throws(
    () => registry.register(new PlainTextProcessor()),
    (error: unknown) => error instanceof AppError && error.code === 'KNOWLEDGE_PROCESSING_FAILED'
  );
});
