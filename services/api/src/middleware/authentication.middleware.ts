import type { RequestHandler } from 'express';
import type { AuthenticationService } from '../services/authentication/authentication.types.js';
import type { TrustedAuthenticationContextRegistry } from '../services/authorization/authentication-context.registry.js';

export function createAuthenticationMiddleware(
  authentication: AuthenticationService,
  contexts?: TrustedAuthenticationContextRegistry
): RequestHandler {
  return (request, response, next) => {
    void authentication.authenticate(request).then((identity) => {
      if (identity) {
        const authorizationContextRef = contexts?.register(identity) ?? undefined;
        request.context = { ...request.context, userId: identity.userId, identity, authorizationContextRef };
        if (authorizationContextRef) {
          const revokeContext = (): void => contexts?.revoke(authorizationContextRef);
          response.once('finish', revokeContext);
          response.once('close', revokeContext);
        }
      }
      next();
    }).catch(next);
  };
}