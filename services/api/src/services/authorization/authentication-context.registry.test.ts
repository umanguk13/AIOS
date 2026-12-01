import test from 'node:test';
import assert from 'node:assert/strict';
import { TrustedAuthenticationContextRegistry } from './authentication-context.registry.js';

const USER_ID = '00000000-0000-4000-8000-000000000001';

test('trusted authentication contexts are server-generated, copied, and revocable', () => {
  const registry = new TrustedAuthenticationContextRegistry();
  const identity = { userId: USER_ID, provider: 'oidc', subject: 'subject-1' };
  const reference = registry.register(identity);
  assert.ok(reference);
  assert.notEqual(reference, identity.userId);
  identity.subject = 'changed-after-registration';
  assert.deepEqual(registry.resolve(reference), {
    userId: USER_ID,
    provider: 'oidc',
    subject: 'subject-1'
  });
  registry.revoke(reference);
  assert.equal(registry.resolve(reference), null);
});

test('invalid identities and expired contexts cannot resolve', () => {
  let now = 1_000;
  const registry = new TrustedAuthenticationContextRegistry(() => now);
  assert.equal(registry.register({ userId: 'caller-selected-id', provider: 'oidc', subject: 'subject' }), null);
  const reference = registry.register({ userId: USER_ID, provider: 'oidc', subject: 'subject' });
  assert.ok(reference);
  now += 5 * 60 * 1000;
  assert.equal(registry.resolve(reference), null);
});

test('a retained trusted context survives request close only until its execution releases it', () => {
  const registry = new TrustedAuthenticationContextRegistry();
  const reference = registry.register({ userId: USER_ID, provider: 'oidc', subject: 'subject' });
  assert.ok(reference);
  assert.equal(registry.retain(reference), true);
  registry.revoke(reference);
  assert.deepEqual(registry.resolve(reference), {
    userId: USER_ID,
    provider: 'oidc',
    subject: 'subject'
  });
  registry.release(reference);
  assert.equal(registry.resolve(reference), null);
});

test('retained contexts still expire at the original request-context deadline', () => {
  let now = 1_000;
  const registry = new TrustedAuthenticationContextRegistry(() => now);
  const reference = registry.register({ userId: USER_ID, provider: 'oidc', subject: 'subject' });
  assert.ok(reference);
  assert.equal(registry.retain(reference), true);
  registry.revoke(reference);
  now += 5 * 60 * 1000;
  assert.equal(registry.resolve(reference), null);
});
