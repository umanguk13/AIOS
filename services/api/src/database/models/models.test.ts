import test from 'node:test';
import assert from 'node:assert/strict';

import { createSequelizeInstance } from '../sequelize.js';
import { registerModels } from './index.js';

function createModelRegistry() {
  const sequelize = createSequelizeInstance('test');
  const models = registerModels(sequelize);
  return { sequelize, models };
}

test('core models use the expected tables and typed attributes', async () => {
  const { sequelize, models } = createModelRegistry();

  try {
    assert.equal(models.User.tableName, 'users');
    assert.equal(models.Project.tableName, 'projects');
    assert.equal(models.Conversation.tableName, 'conversations');
    assert.equal(models.Message.tableName, 'messages');
    assert.equal(models.Task.tableName, 'tasks');
    assert.equal(models.Message.getAttributes().metadata.type.toString({}), 'JSONB');
    assert.equal(models.Conversation.getAttributes().metadata.type.toString({}), 'JSONB');
    assert.equal(models.Message.getAttributes().requestId.field, 'request_id');
    assert.equal(models.Task.getAttributes().input.type.toString({}), 'JSONB');
    assert.equal(models.Message.getAttributes().content.type.toString({}), 'TEXT');
    assert.equal(models.Memory.tableName, 'memories');
    assert.equal(models.Memory.getAttributes().value.type.toString({}), 'JSONB');
    assert.equal(models.MemoryEmbedding.tableName, 'memory_embeddings');
    assert.equal(models.MemoryEmbedding.getAttributes().vector.type.toString({}), 'JSONB');
    assert.equal(models.KnowledgeSource.tableName, 'knowledge_sources');
    assert.equal(models.KnowledgeDocument.tableName, 'knowledge_documents');
    assert.equal(models.KnowledgeDocumentVersion.tableName, 'knowledge_document_versions');
    assert.equal(models.KnowledgeDocumentVersion.getAttributes().contentHash.field, 'content_hash');
    assert.equal(models.KnowledgeDocumentChunk.tableName, 'knowledge_document_chunks');
    assert.equal(models.KnowledgeDocumentChunk.getAttributes().documentVersionId.field, 'document_version_id');
    assert.equal(models.KnowledgeDocumentChunk.getAttributes().contentHash.field, 'content_hash');

    const user = models.User.build({
      email: '  USER@Example.COM ',
      displayName: 'Example User'
    });
    await user.validate();
    assert.equal(user.email, 'user@example.com');
  } finally {
    await sequelize.close();
  }
});

test('core associations are registered with explicit aliases', async () => {
  const { sequelize, models } = createModelRegistry();

  try {
    assert.ok(models.User.associations.projects);
    assert.ok(models.User.associations.conversations);
    assert.ok(models.User.associations.messages);
    assert.ok(models.User.associations.memories);
    assert.ok(models.User.associations.tasks);
    assert.ok(models.Project.associations.conversations);
    assert.ok(models.Project.associations.memories);
    assert.ok(models.Project.associations.tasks);
    assert.ok(models.Conversation.associations.messages);
    assert.ok(models.Conversation.associations.memories);
    assert.ok(models.Conversation.associations.tasks);
    assert.ok(models.Memory.associations.embeddings);
    assert.ok(models.MemoryEmbedding.associations.memory);
    assert.ok(models.KnowledgeSource.associations.documents);
    assert.ok(models.KnowledgeDocument.associations.versions);
    assert.ok(models.KnowledgeDocumentVersion.associations.document);
    assert.ok(models.KnowledgeDocument.associations.chunks);
    assert.ok(models.KnowledgeDocumentVersion.associations.chunks);
    assert.ok(models.KnowledgeDocumentChunk.associations.document);
    assert.ok(models.KnowledgeDocumentChunk.associations.documentVersion);
  } finally {
    await sequelize.close();
  }
});

test('memory embedding model validates dimensions, finite vectors, and source identity', async () => {
  const { sequelize, models } = createModelRegistry();

  try {
    const validEmbedding = models.MemoryEmbedding.build({
      userId: '00000000-0000-4000-8000-000000000001',
      memoryId: '00000000-0000-4000-8000-000000000002',
      sourceType: 'MEMORY',
      sourceId: '00000000-0000-4000-8000-000000000002',
      provider: 'test',
      model: 'test-embedding-v1',
      dimensions: 2,
      vector: [0.25, -0.5],
      contentHash: 'a'.repeat(64),
      embeddingVersion: 'v1',
      metadata: {}
    });
    await validEmbedding.validate();

    validEmbedding.vector = [0.25, Number.POSITIVE_INFINITY];
    await assert.rejects(() => validEmbedding.validate());

    validEmbedding.vector = [0.25];
    await assert.rejects(() => validEmbedding.validate());

    validEmbedding.vector = [0.25, -0.5];
    validEmbedding.sourceId = '00000000-0000-4000-8000-000000000003';
    await assert.rejects(() => validEmbedding.validate());
  } finally {
    await sequelize.close();
  }
});

test('memory model validates its scope ownership and bounded numeric fields', async () => {
  const { sequelize, models } = createModelRegistry();

  try {
    const validMemory = models.Memory.build({
      userId: '00000000-0000-4000-8000-000000000001',
      projectId: null,
      conversationId: null,
      scope: 'USER',
      type: 'USER_PREFERENCE',
      key: 'preferred_language',
      value: { language: 'TypeScript' },
      source: 'USER_EXPLICIT'
    });
    await validMemory.validate();

    const invalidScope = models.Memory.build({
      userId: '00000000-0000-4000-8000-000000000001',
      projectId: '00000000-0000-4000-8000-000000000002',
      conversationId: null,
      scope: 'USER',
      type: 'USER_PREFERENCE',
      key: 'preferred_language',
      value: 'TypeScript',
      source: 'USER_EXPLICIT'
    });
    await assert.rejects(() => invalidScope.validate());

    const invalidConfidence = models.Memory.build({
      userId: '00000000-0000-4000-8000-000000000001',
      projectId: null,
      conversationId: null,
      scope: 'USER',
      type: 'USER_PREFERENCE',
      key: 'preferred_language',
      value: 'TypeScript',
      source: 'USER_EXPLICIT',
      confidence: 1.1
    });
    await assert.rejects(() => invalidConfidence.validate());
  } finally {
    await sequelize.close();
  }
});

test('required model fields and status validators are enforced before persistence', async () => {
  const { sequelize, models } = createModelRegistry();

  try {
    const missingName = models.Project.build({
      ownerId: '00000000-0000-0000-0000-000000000001',
      name: ''
    });
    await assert.rejects(() => missingName.validate());

    const invalidTask = models.Task.build({
      userId: '00000000-0000-0000-0000-000000000001',
      type: 'analysis',
      status: 'invalid' as never,
      title: 'Invalid task'
    });
    await assert.rejects(() => invalidTask.validate());
  } finally {
    await sequelize.close();
  }
});
