import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';

import { AppConfigService } from '../config/app-config.service';
import { HealthResponse } from '../models/health.models';

@Injectable({ providedIn: 'root' })
export class HealthApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly readinessUrl = `${this.config.apiBaseUrl.replace(/\/+$/, '')}/health/ready`;

  getReadiness(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(this.readinessUrl).pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 503 && isHealthResponse(error.error)) {
          return of(error.error);
        }
        return throwError(() => error);
      })
    );
  }
}

function isHealthResponse(value: unknown): value is HealthResponse {
  if (!isRecord(value) || typeof value['success'] !== 'boolean' || !isRecord(value['data'])) return false;
  const data = value['data'];
  if (data['status'] !== 'ready' && data['status'] !== 'not_ready') return false;
  const dependencies = data['dependencies'];
  if (!isRecord(dependencies)) return false;
  return isDependency(dependencies['postgres'])
    && isDependency(dependencies['redis'])
    && isDependency(dependencies['aiEngine']);
}

function isDependency(value: unknown): boolean {
  return isRecord(value) && (value['status'] === 'ok' || value['status'] === 'unavailable'
    || value['status'] === 'not_configured');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
