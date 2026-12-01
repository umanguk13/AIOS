import type { AuthenticatedIdentity } from '../services/authentication/authentication.types.js';

export interface RequestContext {
  requestId: string;
  userId?: string;
  sessionId?: string;
  identity?: AuthenticatedIdentity;
  authorizationContextRef?: string;
}
