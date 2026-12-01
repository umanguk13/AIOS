import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import { createConfiguredAuthenticationService, DevelopmentHeaderAuthenticationService, RejectingAuthenticationService } from './authentication.service.js';
import type { ApiConfig } from '../../config/env.js';

const USER = '00000000-0000-4000-8000-000000000001';
function request(headers: Record<string, string>): Request {
  return { header: (name: string) => headers[name.toLowerCase()] } as Request;
}

function minimalConfig(nodeEnv: 'development' | 'test' | 'production', developmentAuthEnabled: boolean): ApiConfig {
  return { backend: { nodeEnv, developmentAuthEnabled } } as ApiConfig;
}

test('development identity requires explicit enablement and the dedicated header', async () => {
  const enabled = new DevelopmentHeaderAuthenticationService(true, 'test');
  assert.deepEqual(await enabled.authenticate(request({ 'x-development-user-id': USER })), { userId: USER, provider: 'development', subject: USER });
  assert.equal(await enabled.authenticate(request({ 'x-user-id': USER })), null);
  assert.equal(await new DevelopmentHeaderAuthenticationService(false, 'test').authenticate(request({ 'x-development-user-id': USER })), null);
});

test('production rejects development identity even when the adapter is accidentally enabled', async () => {
  assert.equal(await new DevelopmentHeaderAuthenticationService(true, 'production').authenticate(request({ 'x-development-user-id': USER })), null);
  const configured = createConfiguredAuthenticationService(minimalConfig('production', true));
  assert.ok(configured instanceof RejectingAuthenticationService);
  assert.equal(await configured.authenticate(request({ 'x-development-user-id': USER })), null);
});

test('configured non-production identity defaults to rejecting until explicitly enabled', async () => {
  const disabled = createConfiguredAuthenticationService(minimalConfig('development', false));
  assert.ok(disabled instanceof RejectingAuthenticationService);
  assert.equal(await disabled.authenticate(request({ 'x-development-user-id': USER })), null);
  const enabled = createConfiguredAuthenticationService(minimalConfig('test', true));
  assert.deepEqual(await enabled.authenticate(request({ 'x-development-user-id': USER })), { userId: USER, provider: 'development', subject: USER });
});
