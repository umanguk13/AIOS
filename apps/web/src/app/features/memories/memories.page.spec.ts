import '@angular/compiler';
import { parseTemplate } from '@angular/compiler';
import { readFileSync } from 'node:fs';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { MemoryDTO, MemoryOverviewDTO } from '../../core/models/memory.models';
import { MemoryApiService } from '../../core/services/memory-api.service';
import { ProjectApiService } from '../../core/services/project-api.service';
import { MemoriesPage } from './memories.page';

const memory: MemoryDTO = {
  id: 'memory-1', userId: 'owner-1', projectId: null, conversationId: null, scope: 'USER',
  type: 'USER_FACT', key: 'preferred_language', value: 'TypeScript', description: null,
  status: 'ACTIVE', source: 'USER_EXPLICIT', confidence: 1, importance: 0.5, metadata: {},
  expiresAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z'
};

const overview: MemoryOverviewDTO = {
  totalCount: 1,
  activeCount: 1,
  archivedCount: 0,
  inactiveOrExpiredCount: 0,
  byType: { USER_FACT: 1 },
  recentlyUpdated: [memory]
};

function fixture() {
  const api = {
    overview: vi.fn(() => of({ success: true, data: overview })),
    list: vi.fn(() => of({ success: true, data: { items: [memory], nextCursor: null } })),
    get: vi.fn(() => of({ success: true, data: memory })),
    create: vi.fn(() => of({ success: true, data: { ...memory, id: 'memory-2', key: 'new_fact' } })),
    update: vi.fn(() => of({ success: true, data: { ...memory, value: 'Updated' } })),
    archive: vi.fn(() => of({ success: true, data: { ...memory, status: 'ARCHIVED' as const } })),
    restore: vi.fn(() => of({ success: true, data: memory }))
  };
  const projectApi = {
    list: vi.fn(() => of({ success: true, data: [] }))
  };
  const page = new MemoriesPage(api as unknown as MemoryApiService, projectApi as unknown as ProjectApiService);
  return { api, projectApi, page };
}

describe('memories page', () => {
  it('renders the truthful memory-management states and controls', () => {
    const source = readFileSync(new URL('./memories.page.ts', import.meta.url), 'utf8');
    const template = source.match(/template: `([\s\S]*?)`,/)![1];
    expect(parseTemplate(template, 'memories.page.ts').errors).toBeNull();
    expect(template).toContain('does not automatically capture conversations');
    expect(template).toContain('semantic retrieval is not available');
    expect(template).toContain('role="alert"');
    expect(template).toContain('Archive');
    expect(template).toContain('Restore');
    expect(source).toContain("source: 'USER_EXPLICIT'");
    expect(source).not.toContain('SYSTEM_CREATED');
  });

  it('loads the API overview, projects, and owner-scoped memory list', () => {
    const { api, projectApi, page } = fixture();
    page.ngOnInit();

    expect(api.overview).toHaveBeenCalledOnce();
    expect(projectApi.list).toHaveBeenCalledWith({ limit: 100 });
    expect(api.list).toHaveBeenCalledWith({});
    expect(page.overview()).toEqual(overview);
    expect(page.memories()).toEqual([memory]);
    page.ngOnDestroy();
  });

  it('applies supported filters and exact-key search through the API contract', () => {
    const { api, page } = fixture();
    page.scopeFilter = 'PROJECT';
    page.projectFilter = 'project-1';
    page.typeFilter = 'PROJECT_FACT';
    page.statusFilter = 'ARCHIVED';
    page.keyQuery = 'team goal';
    page.loadMemories();

    expect(api.list).toHaveBeenCalledWith({
      scope: 'PROJECT',
      projectId: 'project-1',
      type: 'PROJECT_FACT',
      status: 'ARCHIVED',
      key: 'team goal'
    });
    page.ngOnDestroy();
  });

  it('creates only explicit user memories with the required source marker', () => {
    const { api, page } = fixture();
    page.draftKey = 'new_fact';
    page.draftValue = 'Explicitly saved';
    page.saveMemory();

    expect(api.create).toHaveBeenCalledWith({
      scope: 'USER',
      type: 'USER_FACT',
      key: 'new_fact',
      value: 'Explicitly saved',
      source: 'USER_EXPLICIT'
    });
    expect(page.notice()).toBe('Memory created.');
    expect(page.memories()[0].key).toBe('new_fact');
    page.ngOnDestroy();
  });

  it('loads current details before editing and preserves structured JSON values', () => {
    const structuredMemory = { ...memory, value: { languages: ['TypeScript'] } };
    const { api, page } = fixture();
    api.get.mockReturnValue(of({ success: true, data: structuredMemory }));
    page.beginEdit(memory);

    expect(api.get).toHaveBeenCalledWith(memory.id);
    expect(page.draftValueIsJson).toBe(true);
    expect(page.draftValue).toContain('"TypeScript"');
    page.draftValue = '{"languages":["JavaScript"]}';
    page.saveMemory();

    expect(api.update).toHaveBeenCalledWith(memory.id, {
      value: { languages: ['JavaScript'] },
      description: null
    });
    page.ngOnDestroy();
  });

  it('requires explicit archive confirmation and supports restoring archived records', () => {
    const { api, page } = fixture();
    page.requestArchive(memory);
    expect(api.archive).not.toHaveBeenCalled();
    page.confirmArchive();
    expect(api.archive).toHaveBeenCalledWith(memory.id);
    expect(page.memories()[0].status).toBe('ARCHIVED');

    const archived = { ...memory, status: 'ARCHIVED' as const };
    page.restore(archived);
    expect(api.restore).toHaveBeenCalledWith(memory.id);
    expect(page.memories()[0].status).toBe('ACTIVE');
    page.ngOnDestroy();
  });

  it('keeps API failures visible instead of reporting a successful list load', () => {
    const { api, page } = fixture();
    api.list.mockReturnValue(throwError(() => new Error('unauthorized')));
    page.loadMemories();

    expect(page.error()).toContain('Could not load memory records');
    expect(page.loading()).toBe(false);
    expect(page.notice()).toBe('');
    page.ngOnDestroy();
  });
});
