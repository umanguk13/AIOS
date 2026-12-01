import test from 'node:test';
import assert from 'node:assert/strict';
import { getConfig } from './index.js';

test('database configuration does not invent a password when DB_PASSWORD is absent', () => {
  const keys = ['NODE_ENV', 'DB_NAME', 'DB_TEST_NAME', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DATABASE_URL'] as const;
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.NODE_ENV = 'test';
    process.env.DB_NAME = 'aios';
    process.env.DB_TEST_NAME = 'aios_test';
    process.env.DB_HOST = 'localhost';
    process.env.DB_PORT = '5432';
    process.env.DB_USER = 'aios';
    delete process.env.DB_PASSWORD;
    delete process.env.DATABASE_URL;

    const config = getConfig();
    const parsed = new URL(config.backend.databaseUrl);
    assert.equal(config.backend.dbPassword, '');
    assert.equal(parsed.password, '');
    assert.equal(parsed.pathname, '/aios_test');
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('RAG configuration defaults disabled and applies bounded defaults', () => {
  const keys = [
    'RAG_ENABLED', 'RAG_MAX_TOP_K', 'RAG_DEFAULT_TOP_K', 'RAG_SCORE_THRESHOLD',
    'RAG_MAX_CONTEXT_CHARS', 'RAG_MAX_RESULTS', 'RAG_MAX_DOCUMENT_SIZE', 'RAG_RETRIEVAL_TIMEOUT_MS'
  ] as const;
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    const config = getConfig().backend;
    assert.equal(config.ragEnabled, false);
    assert.equal(config.ragMaxTopK, 20);
    assert.equal(config.ragDefaultTopK, 5);
    assert.equal(config.ragScoreThreshold, 0);
    assert.equal(config.ragMaxContextChars, 12000);
    assert.equal(config.ragMaxResults, 50);
    assert.equal(config.ragMaxDocumentSize, 10485760);
    assert.equal(config.ragRetrievalTimeoutMs, 5000);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('RAG configuration rejects invalid booleans, unbounded values, and inconsistent topK settings', () => {
  const keys = ['RAG_ENABLED', 'RAG_MAX_TOP_K', 'RAG_DEFAULT_TOP_K'] as const;
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.RAG_ENABLED = 'maybe';
    assert.throws(() => getConfig(), /RAG_ENABLED must be a boolean/);
    delete process.env.RAG_ENABLED;
    process.env.RAG_MAX_TOP_K = '101';
    assert.throws(() => getConfig(), /RAG_MAX_TOP_K must be between/);
    process.env.RAG_MAX_TOP_K = '4';
    process.env.RAG_DEFAULT_TOP_K = '5';
    assert.throws(() => getConfig(), /RAG_DEFAULT_TOP_K must not exceed/);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('document processing limits use bounded defaults and reject unsafe chunk overlap', () => {
  const keys = [
    'KNOWLEDGE_MAX_PROCESSING_BYTES', 'KNOWLEDGE_MAX_TEXT_CHARS', 'KNOWLEDGE_MAX_CHUNKS',
    'KNOWLEDGE_MAX_CHUNK_CHARS', 'KNOWLEDGE_CHUNK_OVERLAP_CHARS', 'KNOWLEDGE_MAX_METADATA_BYTES',
    'KNOWLEDGE_MAX_JSON_DEPTH', 'KNOWLEDGE_MAX_JSON_ARRAY_ITEMS', 'KNOWLEDGE_MAX_CSV_ROWS',
    'KNOWLEDGE_MAX_CSV_COLUMNS', 'KNOWLEDGE_PROCESSING_TIMEOUT_MS'
  ] as const;
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    const config = getConfig().backend;
    assert.equal(config.knowledgeMaxProcessingBytes, 10485760);
    assert.equal(config.knowledgeMaxTextChars, 500000);
    assert.equal(config.knowledgeMaxChunks, 5000);
    assert.equal(config.knowledgeMaxChunkChars, 4000);
    assert.equal(config.knowledgeChunkOverlapChars, 400);
    assert.equal(config.knowledgeMaxMetadataBytes, 16384);
    assert.equal(config.knowledgeMaxJsonDepth, 20);
    assert.equal(config.knowledgeMaxJsonArrayItems, 10000);
    assert.equal(config.knowledgeMaxCsvRows, 100000);
    assert.equal(config.knowledgeMaxCsvColumns, 200);
    assert.equal(config.knowledgeProcessingTimeoutMs, 30000);

    process.env.KNOWLEDGE_MAX_CHUNK_CHARS = '128';
    process.env.KNOWLEDGE_CHUNK_OVERLAP_CHARS = '129';
    assert.throws(() => getConfig(), /KNOWLEDGE_CHUNK_OVERLAP_CHARS must not exceed/);
    process.env.KNOWLEDGE_MAX_CSV_ROWS = '500001';
    process.env.KNOWLEDGE_CHUNK_OVERLAP_CHARS = '0';
    assert.throws(() => getConfig(), /KNOWLEDGE_MAX_CSV_ROWS must be between/);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
