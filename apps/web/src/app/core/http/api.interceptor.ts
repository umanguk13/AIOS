import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';

import { RequestContextService } from './request-context.service';
import { NotificationService } from '../services/notification.service';
import { DevelopmentIdentityService } from '../services/development-identity.service';
import { AppConfigService } from '../config/app-config.service';

export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  const requestContext = inject(RequestContextService);
  const notifications = inject(NotificationService);
  const developmentIdentity = inject(DevelopmentIdentityService);
  const config = inject(AppConfigService);
  const requestId = request.headers.get('X-Request-ID') ?? requestContext.createRequestId();
  let headers = request.headers.set('X-Request-ID', requestId);
  const developmentUserId = developmentIdentity.getHeaderUserId();
  const apiBaseUrl = config.apiBaseUrl.replace(/\/+$/, '');
  const isApiRequest = request.url === apiBaseUrl || request.url.startsWith(`${apiBaseUrl}/`);
  if (developmentUserId && isApiRequest) headers = headers.set('X-Development-User-ID', developmentUserId);
  const correlatedRequest = request.clone({ headers });

  return next(correlatedRequest).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) {
        requestContext.recordResponse(event.headers.get('X-Request-ID'));
      }
    }),
    catchError((error: HttpErrorResponse) => {
      const serverRequestId = error.headers?.get('X-Request-ID');
      requestContext.recordResponse(serverRequestId);
      notifications.error(errorMessage(error), serverRequestId ?? requestId);
      return throwError(() => error);
    })
  );
};

function errorMessage(error: HttpErrorResponse): string {
  if (error.status === 0) return 'The API is unavailable right now.';
  if (error.status === 401) return 'Your session needs attention.';
  if (error.status === 403) return 'You do not have access to that resource.';
  if (error.status === 404) return 'That resource could not be found.';
  if (error.status >= 500) return 'The service is having trouble. Please try again.';
  return error.error?.error?.message ?? 'Something went wrong. Please try again.';
}
