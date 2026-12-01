import '@angular/compiler';
import { parseTemplate } from '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { readFileSync } from 'node:fs';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { HealthApiService } from '../../core/services/health-api.service';
import { DashboardPage } from './dashboard.page';
import { ProfileService } from '../../core/services/profile.service';

const ready = {
  success: true,
  data: {
    status: 'ready' as const,
    dependencies: {
      postgres: { status: 'ok' as const },
      redis: { status: 'not_configured' as const },
      aiEngine: { status: 'ok' as const }
    }
  }
};

function fixture() {
  const health = { getReadiness: vi.fn(() => of(ready)) };
  const injector = Injector.create({ providers: [{ provide: HealthApiService, useValue: health }, { provide: ProfileService, useValue: {name: () => ''} }] });
  const page = runInInjectionContext(injector, () => new DashboardPage());
  return { health, page };
}

describe('dashboard readiness', () => {
  it('uses live dependency state rather than a fixed date or hard-coded readiness', () => {
    const source = readFileSync(new URL('./dashboard.page.ts', import.meta.url), 'utf8');
    const templateStart = source.indexOf('template: `') + 'template: `'.length;
    const templateEnd = source.indexOf('`', templateStart);
    const template = source.slice(templateStart, templateEnd);
    expect(parseTemplate(template, 'dashboard.page.ts').errors).toBeNull();
    expect(template).toContain('dependencyLabel');
    expect(template).toContain('API readiness');
    expect(template).not.toContain('Tuesday · 29 September 2026');
    expect(template).not.toContain('label="Operational"');
  });

  it('reflects ready and not-ready dependency results', () => {
    const { health, page } = fixture();
    page.ngOnInit();
    expect(page.readiness()).toBe('ready');
    expect(page.dependencies()?.postgres.status).toBe('ok');
    expect(page.dependencyLabel('redis')).toBe('Not configured');
    health.getReadiness.mockReturnValue(of({
      ...ready,
      success: false,
      data: { ...ready.data, status: 'not_ready' }
    }));
    page.refreshReadiness();
    expect(page.readiness()).toBe('not_ready');
    expect(page.readinessTone()).toBe('warning');
    page.ngOnDestroy();
  });

  it('reports an unavailable health endpoint without claiming readiness', () => {
    const { health, page } = fixture();
    health.getReadiness.mockReturnValue(throwError(() => new Error('offline')));
    page.refreshReadiness();
    expect(page.readiness()).toBe('unavailable');
    expect(page.error()).toContain('unavailable');
    page.ngOnDestroy();
  });
});
