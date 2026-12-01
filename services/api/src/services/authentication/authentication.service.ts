import type { Request } from 'express';
import type { ApiConfig } from '../../config/env.js';
import type { AuthenticatedIdentity, AuthenticationService } from './authentication.types.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class RejectingAuthenticationService implements AuthenticationService {
  async authenticate(_request: Request): Promise<null> { return null; }
}

export class DevelopmentHeaderAuthenticationService implements AuthenticationService {
  constructor(private readonly enabled: boolean, private readonly environment: string) {}

  async authenticate(request: Request): Promise<AuthenticatedIdentity | null> {
    if (!this.enabled || this.environment === 'production') return null;
    const userId = request.header('x-development-user-id');
    if (!userId || !uuidPattern.test(userId)) return null;
    return { userId, provider: 'development', subject: userId };
  }
}

export function createConfiguredAuthenticationService(config: ApiConfig): AuthenticationService {
  if (config.backend.developmentAuthEnabled && config.backend.nodeEnv !== 'production') {
    return new DevelopmentHeaderAuthenticationService(true, config.backend.nodeEnv);
  }
  return new RejectingAuthenticationService();
}