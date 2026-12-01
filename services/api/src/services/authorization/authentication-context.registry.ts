import { randomUUID } from 'node:crypto';
import type { AuthenticatedIdentity } from '../authentication/authentication.types.js';

const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROVIDER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const CONTEXT_TTL_MS = 5 * 60 * 1000;

interface ContextEntry {
  identity: AuthenticatedIdentity;
  expiresAt: number;
  retainCount: number;
  requestClosed: boolean;
}

export class TrustedAuthenticationContextRegistry {
  private readonly contexts = new Map<string, ContextEntry>();

  constructor(private readonly now: () => number = Date.now) {}

  register(identity: AuthenticatedIdentity): string | null {
    if (!identity || !USER_ID.test(identity.userId)
      || !PROVIDER.test(identity.provider)
      || typeof identity.subject !== 'string'
      || identity.subject.length < 1 || identity.subject.length > 512) return null;

    const reference = randomUUID();
    this.contexts.set(reference, {
      identity: { userId: identity.userId, provider: identity.provider, subject: identity.subject },
      expiresAt: this.now() + CONTEXT_TTL_MS,
      retainCount: 0,
      requestClosed: false
    });
    return reference;
  }

  retain(reference: string): boolean {
    const entry = this.contexts.get(reference);
    if (!entry) return false;
    if (entry.expiresAt <= this.now()) {
      this.contexts.delete(reference);
      return false;
    }
    if (entry.requestClosed || entry.retainCount >= 16) return false;
    entry.retainCount += 1;
    return true;
  }

  resolve(reference: string): AuthenticatedIdentity | null {
    const entry = this.contexts.get(reference);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.contexts.delete(reference);
      return null;
    }
    if (entry.requestClosed && entry.retainCount === 0) return null;
    return { ...entry.identity };
  }

  revoke(reference: string): void {
    const entry = this.contexts.get(reference);
    if (!entry) return;
    entry.requestClosed = true;
    if (entry.retainCount === 0) this.contexts.delete(reference);
  }

  release(reference: string): void {
    const entry = this.contexts.get(reference);
    if (!entry) return;
    entry.retainCount = Math.max(0, entry.retainCount - 1);
    if (entry.requestClosed && entry.retainCount === 0) this.contexts.delete(reference);
  }
}
