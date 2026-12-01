import type { Request } from 'express';

export interface AuthenticatedIdentity {
  userId: string;
  provider: string;
  subject: string;
}

export interface AuthenticationService {
  authenticate(request: Request): Promise<AuthenticatedIdentity | null>;
}