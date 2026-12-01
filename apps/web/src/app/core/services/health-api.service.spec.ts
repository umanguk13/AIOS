import '@angular/compiler';

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { firstValueFrom, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AppConfigService } from '../config/app-config.service';
import { HealthApiService } from './health-api.service';

const notReady = {
  success: false,
  data: {
    status: 'not_ready' as const,
    dependencies: {
      postgres: { status: 'unavailable' as const },
      redis: { status: 'not_configured' as const },
      aiEngine: { status: 'not_configured' as const }
    }
  }
};

function serviceFixture(get: ReturnType<typeof vi.fn>) {
  const injector = Injector.create({ providers: [
    { provide: HttpClient, useValue: { get } },
    { provide: AppConfigService, useValue: { apiBaseUrl: '/api' } }
  ] });
  return runInInjectionContext(injector, () => new HealthApiService());
}

describe('health API service', () => {
  it('uses the same-origin API readiness alias and preserves dependency details on 503', async () => {
    const get = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 503, error: notReady })));
    const service = serviceFixture(get);
    const response = await firstValueFrom(service.getReadiness());
    expect(get).toHaveBeenCalledWith('/api/health/ready');
    expect(response.data.status).toBe('not_ready');
    expect(response.data.dependencies.postgres.status).toBe('unavailable');
  });

  it('propagates malformed readiness failures instead of returning a success-shaped fallback', async () => {
    const get = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 503, error: { success: false } })));
    await expect(firstValueFrom(serviceFixture(get).getReadiness())).rejects.toMatchObject({ status: 503 });
  });
});
