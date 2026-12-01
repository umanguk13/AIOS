import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { createAuthenticationMiddleware } from '../middleware/authentication.middleware.js';
import { createErrorMiddleware } from '../middleware/error.middleware.js';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';
import type { Logger } from '../logging/logger.js';
import { DevelopmentHeaderAuthenticationService } from '../services/authentication/authentication.service.js';
import type { KnowledgeDocumentService } from '../services/knowledge/knowledge-document.service.js';
import { createKnowledgeRouter } from './knowledge.routes.js';

const USER = '00000000-0000-4000-8000-000000000001';
const SOURCE = '00000000-0000-4000-8000-000000000002';
const DOCUMENT = '00000000-0000-4000-8000-000000000003';
const logger: Logger = { debug() {}, info() {}, warn() {}, error() {} };

async function withServer(
  service: Partial<KnowledgeDocumentService>,
  run: (url: string) => Promise<void>
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(requestIdMiddleware);
  app.use(createAuthenticationMiddleware(new DevelopmentHeaderAuthenticationService(true, 'test')));
  app.use(createKnowledgeRouter(service as KnowledgeDocumentService));
  app.use(createErrorMiddleware(logger));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('knowledge inspection and source metadata routes derive ownership from authenticated context', async () => {
  const owners: string[] = [];
  const service: Partial<KnowledgeDocumentService> = {
    getDocumentDetail: async (ownerId) => {
      owners.push(ownerId);
      return {
        id: DOCUMENT, sourceId: SOURCE, title: 'Notes', contentType: 'text/plain', status: 'PROCESSED',
        currentVersion: 1, documentVersionId: '00000000-0000-4000-8000-000000000004',
        updatedAt: new Date().toISOString(), contentSizeBytes: 12, uploadedAt: new Date().toISOString(),
        processedAt: new Date().toISOString(), chunkCount: 1, extractedPreview: 'Text', previewTruncated: false
      };
    },
    updateSource: async (ownerId) => {
      owners.push(ownerId);
      return {
        id: SOURCE, ownerId, scope: 'USER', name: 'Updated', description: null, sourceType: 'UPLOAD',
        status: 'ACTIVE', metadata: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
    },
    archiveSource: async (ownerId) => {
      owners.push(ownerId);
      return {
        id: SOURCE, ownerId, scope: 'USER', name: 'Updated', description: null, sourceType: 'UPLOAD',
        status: 'ARCHIVED', metadata: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
    }
  };
  await withServer(service, async (url) => {
    const headers = { 'x-development-user-id': USER };
    const detail = await fetch(`${url}/knowledge/documents/${DOCUMENT}`, { headers });
    assert.equal(detail.status, 200);
    const updated = await fetch(`${url}/knowledge/sources/${SOURCE}`, {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Updated' })
    });
    assert.equal(updated.status, 200);

    const invalidArchive = await fetch(`${url}/knowledge/sources/${SOURCE}/archive`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ ownerId: USER })
    });
    assert.equal(invalidArchive.status, 400);

    const archived = await fetch(`${url}/knowledge/sources/${SOURCE}/archive`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: '{}'
    });
    assert.equal(archived.status, 200);
    assert.deepEqual(owners, [USER, USER, USER]);
  });
});
