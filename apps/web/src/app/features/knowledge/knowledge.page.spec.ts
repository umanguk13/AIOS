import '@angular/compiler';
import { HttpErrorResponse } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { KnowledgeApiService, StudioDocument, StudioSource } from '../../core/services/knowledge-api.service';
import { KnowledgePage } from './knowledge.page';

const source: StudioSource = { id: 's1', name: 'Research', description: null, scope: 'USER', status: 'ACTIVE' };
const doc: StudioDocument = {
  id: 'd1', sourceId: source.id, title: 'Notes', contentType: 'text/plain', currentVersion: 4,
  documentVersionId: 'v4', status: 'READY', updatedAt: '2026-01-01T00:00:00Z'
};
function fixture() {
  const api = {
    listSources: vi.fn(() => of({ items: [source], nextCursor: null })),
    listDocuments: vi.fn(() => of({ items: [doc], nextCursor: null })),
    getDocument: vi.fn(() => of({ ...doc, contentSizeBytes: 12, uploadedAt: doc.updatedAt, processedAt: null, chunkCount: 0, extractedPreview: null, previewTruncated: false })),
    process: vi.fn(() => of({ status: 'PROCESSED', chunkCount: 3 })),
    createSource: vi.fn(() => of({ ...source, id: 'new' })),
    updateSource: vi.fn((_id, input) => of({ ...source, ...input })),
    archiveSource: vi.fn(() => of(source)),
    upload: vi.fn(() => of({ id: doc.id, documentVersionId: 'v5', status: 'READY', idempotent: false, version: 5 }))
  };
  const injector = Injector.create({ providers: [{ provide: KnowledgeApiService, useValue: api }] });
  return { api, page: runInInjectionContext(injector, () => new KnowledgePage()) };
}

describe('Knowledge Studio', () => {
  it('uses only a processable current version in the selected source and refreshes after processing', () => {
    const { api, page } = fixture();
    page.ngOnInit();
    expect(api.listDocuments).toHaveBeenCalledWith(source.id, null, { title: '', status: '', contentType: '' });
    for (const changes of [{ documentVersionId: null }, { status: 'PROCESSING' }, { sourceId: 'other' }]) {
      page.process({ ...doc, ...changes });
    }
    expect(api.process).not.toHaveBeenCalled();
    page.process(page.documents()[0]);
    expect(api.process).toHaveBeenCalledWith(doc.id, 'v4');
    expect(api.listDocuments).toHaveBeenCalledTimes(2);
    expect(page.notice()).toContain('3 chunks');
  });

  it('creates scoped sources without an owner override and uploads revisions only on explicit submission', () => {
    const { api, page } = fixture();
    page.scope = 'PROJECT'; page.scopeId = 'p1'; page.sourceName = ' Notes ';
    page.create();
    expect(api.createSource).toHaveBeenCalledWith({ name: 'Notes', scope: 'PROJECT', projectId: 'p1' });
    expect(page.selected()?.id).toBe('new');
    page.select(source);
    page.file = new File(['revision'], 'notes.txt'); page.target = doc.id;
    const file = page.file;
    const input = { value: 'notes.txt' } as HTMLInputElement;
    page.upload(input);
    expect(api.upload).toHaveBeenCalledWith(source.id, file, doc.id);
    expect(api.process).not.toHaveBeenCalled();
    expect(page.notice()).toContain('v5 · READY');
    expect(input.value).toBe('');
  });

  it('applies metadata filters on the server and inspects a selected document', () => {
    const { api, page } = fixture();
    page.ngOnInit();
    page.documentFilter = 'budget';
    page.statusFilter = 'PROCESSED';
    page.typeFilter = 'text/csv';
    page.loadDocuments();
    expect(api.listDocuments).toHaveBeenLastCalledWith(source.id, null, {
      title: 'budget', status: 'PROCESSED', contentType: 'text/csv'
    });
    page.inspect(doc);
    expect(api.getDocument).toHaveBeenCalledWith(doc.id);
    expect(page.detail()?.extractedPreview).toBeNull();
  });

  it('updates the selected source metadata without accepting owner identity', () => {
    const { api, page } = fixture();
    page.ngOnInit();
    page.editSourceName = 'Updated';
    page.editSourceDescription = 'Updated description';
    page.updateSource();
    expect(api.updateSource).toHaveBeenCalledWith(source.id, {
      name: 'Updated', description: 'Updated description'
    });
    expect(page.selected()?.name).toBe('Updated');
  });

  it('clears prior owner data after access is lost rather than showing an empty success', () => {
    const { api, page } = fixture();
    page.ngOnInit();
    api.listDocuments.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    page.loadDocuments();
    expect(page.error()).toContain('Sign in');
    expect(page.sourcesLoaded()).toBe(false);
    expect(page.documents()).toEqual([]);
    expect(page.selected()).toBeNull();
  });

  it('does not repeat a pending process request and cancels subscriptions when leaving', () => {
    const { api, page } = fixture();
    page.ngOnInit();
    const pending = new Subject<{ status: string; chunkCount: number }>();
    api.process.mockReturnValue(pending);
    page.process(doc); page.process(doc);
    expect(api.process).toHaveBeenCalledTimes(1);
    page.ngOnDestroy();
    pending.next({ status: 'PROCESSED', chunkCount: 3 });
    expect(page.notice()).toBe('');
  });
});
