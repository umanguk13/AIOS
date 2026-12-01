import '@angular/compiler';
import { parseTemplate } from '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { readFileSync } from 'node:fs';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { ProjectDTO } from '../../core/models/project.models';
import { ProjectApiService } from '../../core/services/project-api.service';
import { ProjectsPage } from './projects.page';

const project: ProjectDTO = {
  id: 'project-1', ownerId: 'owner-1', name: 'Research', description: null, status: 'active',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z'
};

function fixture() {
  const api = {
    list: vi.fn(() => of({ success: true, data: [project] })),
    create: vi.fn(() => of({ success: true, data: { ...project, id: 'project-2', name: 'New project' } })),
    update: vi.fn(() => of({ success: true, data: { ...project, name: 'Updated project' } })),
    archive: vi.fn(() => of({ success: true, data: { ...project, status: 'archived' as const } })),
    restore: vi.fn(() => of({ success: true, data: project }))
  };
  const injector = Injector.create({ providers: [{ provide: ProjectApiService, useValue: api }] });
  const page = runInInjectionContext(injector, () => new ProjectsPage());
  return { api, page };
}

describe('projects page', () => {
  it('has functional actions and accessible loading/error/empty states without placeholders', () => {
    const source = readFileSync(new URL('./projects.page.ts', import.meta.url), 'utf8');
    const template = source.match(/template: `([\s\S]*?)`,/)![1];
    expect(parseTemplate(template, 'projects.page.ts').errors).toBeNull();
    expect(template).toContain('Create project');
    expect(template).toContain('Archive');
    expect(template).toContain('Restore');
    expect(template).toContain('role="alert"');
    expect(template).toContain('role="status"');
    expect(source).not.toContain('showPlaceholder');
  });

  it('loads, creates, updates, archives, and restores projects through the owner-scoped API', () => {
    const { api, page } = fixture();
    page.ngOnInit();
    expect(page.projects()).toEqual([project]);

    page.draftName = 'New project';
    page.createProject();
    expect(api.create).toHaveBeenCalledWith({ name: 'New project' });
    expect(page.projects().map((item) => item.name)).toContain('New project');

    page.beginEdit(project);
    page.editName = 'Updated project';
    page.updateProject(project);
    expect(api.update).toHaveBeenCalledWith(project.id, { name: 'Updated project', description: null });
    expect(page.projects().find((item) => item.id === project.id)?.name).toBe('Updated project');

    page.setStatus(project, 'archived');
    expect(api.archive).toHaveBeenCalledWith(project.id);
    expect(page.projects().find((item) => item.id === project.id)?.status).toBe('archived');
    page.setStatus({ ...project, status: 'archived' }, 'active');
    expect(api.restore).toHaveBeenCalledWith(project.id);
    expect(page.projects().find((item) => item.id === project.id)?.status).toBe('active');
    page.ngOnDestroy();
  });

  it('does not present a failed API request as success', () => {
    const { api, page } = fixture();
    api.list.mockReturnValue(throwError(() => new Error('offline')));
    page.loadProjects();
    expect(page.error()).toContain('failed');
    expect(page.loaded()).toBe(false);
    expect(page.notice()).toBe('');
    page.ngOnDestroy();
  });
});
