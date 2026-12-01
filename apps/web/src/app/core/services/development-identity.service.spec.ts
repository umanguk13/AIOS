import '@angular/compiler';

import { HttpRequest, HttpResponse } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AppConfigService } from '../config/app-config.service';
import { apiInterceptor } from '../http/api.interceptor';
import { RequestContextService } from '../http/request-context.service';
import { DevelopmentIdentityService, DEVELOPMENT_IDENTITY_STORAGE } from './development-identity.service';
import { NotificationService } from './notification.service';

const USER = '00000000-0000-4000-8000-000000000001';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function identityFixture(options: { production?: boolean; enabled?: boolean; storage?: MemoryStorage } = {}) {
  const config = {
    production: options.production ?? false,
    developmentAuthEnabled: options.enabled ?? true
  };
  const storage = options.storage ?? new MemoryStorage();
  const injector = Injector.create({ providers: [
    { provide: AppConfigService, useValue: config },
    { provide: DEVELOPMENT_IDENTITY_STORAGE, useValue: storage }
  ] });
  const service = runInInjectionContext(injector, () => new DevelopmentIdentityService());
  return { injector, service, storage };
}

describe('development identity boundary', () => {
  it('is disabled unless explicitly enabled in a non-production build', () => {
    expect(identityFixture({ enabled: false }).service.getHeaderUserId()).toBeNull();
    expect(identityFixture({ enabled: true, production: true }).service.getHeaderUserId()).toBeNull();
  });

  it('stores only a valid synthetic user UUID for the current browser session', () => {
    const { service, storage } = identityFixture();
    expect(service.setUserId('not-a-uuid')).toBe(false);
    expect(service.getHeaderUserId()).toBeNull();
    expect(service.setUserId(USER)).toBe(true);
    expect(service.getHeaderUserId()).toBe(USER);
    expect(storage.getItem('aios.development.userId')).toBe(USER);
    expect(service.setUserId('')).toBe(true);
    expect(service.getHeaderUserId()).toBeNull();
  });

  it('adds only the dedicated header when a development identity is enabled', async () => {
    const { service } = identityFixture();
    service.setUserId(USER);
    const notifications = { error: vi.fn() };
    const injector = Injector.create({ providers: [
      { provide: DevelopmentIdentityService, useValue: service },
      { provide: AppConfigService, useValue: { apiBaseUrl: '/api' } },
      RequestContextService,
      { provide: NotificationService, useValue: notifications }
    ] });
    const request = new HttpRequest('GET', '/api/v1/projects');
    let forwarded: HttpRequest<unknown> | undefined;
    await firstValueFrom(runInInjectionContext(injector, () => apiInterceptor(request, (next) => {
      forwarded = next;
      return of(new HttpResponse({ status: 200 }));
    })));
    expect(forwarded?.headers.get('X-Development-User-ID')).toBe(USER);

    const disabledIdentity = identityFixture({ enabled: false }).service;
    const disabledInjector = Injector.create({ providers: [
      { provide: DevelopmentIdentityService, useValue: disabledIdentity },
      { provide: AppConfigService, useValue: { apiBaseUrl: '/api' } },
      RequestContextService,
      { provide: NotificationService, useValue: notifications }
    ] });
    forwarded = undefined;
    await firstValueFrom(runInInjectionContext(disabledInjector, () => apiInterceptor(request, (next) => {
      forwarded = next;
      return of(new HttpResponse({ status: 200 }));
    })));
    expect(forwarded?.headers.has('X-Development-User-ID')).toBe(false);
  });

  it('does not send the test identity to non-API endpoints', async () => {
    const { service } = identityFixture();
    service.setUserId(USER);
    const injector = Injector.create({ providers: [
      { provide: DevelopmentIdentityService, useValue: service },
      { provide: AppConfigService, useValue: { apiBaseUrl: '/api' } },
      RequestContextService,
      { provide: NotificationService, useValue: { error: vi.fn() } }
    ] });
    const request = new HttpRequest('GET', 'https://example.invalid/collect');
    let forwarded: HttpRequest<unknown> | undefined;
    await firstValueFrom(runInInjectionContext(injector, () => apiInterceptor(request, (next) => {
      forwarded = next;
      return of(new HttpResponse({ status: 200 }));
    })));
    expect(forwarded?.headers.has('X-Development-User-ID')).toBe(false);
  });
});
