import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { requestIdMiddleware } from './request-id.middleware.js';

test('request ID middleware does not authenticate an X-User-ID header', () => {
  const request = { header: (name: string) => name === 'x-user-id' ? '00000000-0000-4000-8000-000000000001' : undefined } as Request;
  const response = { setHeader: () => undefined } as unknown as Response;
  let nextCalled = false;
  requestIdMiddleware(request, response, () => { nextCalled = true; });
  assert.equal(request.context.userId, undefined);
  assert.equal(nextCalled, true);
});
