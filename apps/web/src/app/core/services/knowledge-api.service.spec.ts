import '@angular/compiler';
import { HttpClient } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../config/app-config.service';
import { KnowledgeApiService } from './knowledge-api.service';

function fixture() {
  const http = { get: vi.fn(), post: vi.fn(), patch: vi.fn() };
  const injector = Injector.create({ providers: [
    { provide: HttpClient, useValue: http }, { provide: AppConfigService, useValue: { apiBaseUrl: '/api' } }
  ] });
  return { http, service: runInInjectionContext(injector, () => new KnowledgeApiService()) };
}

describe('knowledge API', () => {
  it('reads document metadata for a selected source using the server cursor', async () => {
    const { http, service } = fixture();
    http.get.mockReturnValue(of({ success: true, data: { items: [], nextCursor: null } }));
    await firstValueFrom(service.listDocuments('s1', 'next+page='));
    const [url, { params }] = http.get.mock.calls[0];
    expect(url).toBe('/api/v1/knowledge/documents');
    expect(params.get('sourceId')).toBe('s1');
    expect(params.get('cursor')).toBe('next+page=');
    expect(params.has('ownerId')).toBe(false);
  });

  it('sends bounded metadata filters and requests a document detail endpoint', async () => {
    const { http, service } = fixture();
    http.get.mockReturnValue(of({ success: true, data: { items: [], nextCursor: null } }));
    await firstValueFrom(service.listDocuments('source id', null, {
      title: '  planning ', status: 'PROCESSED', contentType: 'text/markdown'
    }));
    const [listUrl, { params }] = http.get.mock.calls[0];
    expect(listUrl).toBe('/api/v1/knowledge/documents');
    expect(params.get('title')).toBe('planning');
    expect(params.get('status')).toBe('PROCESSED');
    expect(params.get('contentType')).toBe('text/markdown');

    http.get.mockReturnValue(of({ success: true, data: { id: 'doc/1' } }));
    await firstValueFrom(service.getDocument('doc/1'));
    expect(http.get.mock.calls[1][0]).toBe('/api/v1/knowledge/documents/doc%2F1');
  });

  it('posts raw bytes with the ingestion MIME and version-target headers', async () => {
    const { http, service } = fixture();
    http.post.mockReturnValue(of({ success: true, data: { id: 'd1', version: 4 } }));
    const file = new File(['a,b'], 'report.CSV', { type: 'application/vnd.ms-excel' });
    await firstValueFrom(service.upload('s1', file, 'd1'));
    const [url, body, { headers }] = http.post.mock.calls[0];
    expect(url).toBe('/api/v1/knowledge/documents');
    expect(body).toBe(file);
    expect(headers.get('Content-Type')).toBe('text/csv');
    expect(headers.get('X-Knowledge-Filename')).toBe(file.name);
    expect(headers.get('X-Knowledge-Source-Id')).toBe('s1');
    expect(headers.get('X-Knowledge-Document-Id')).toBe('d1');
  });

  it('rejects unsupported uploads locally and propagates failed API envelopes', async () => {
    const { http, service } = fixture();
    await expect(firstValueFrom(service.upload('s1', new File(['data'], 'notes.pdf')))).rejects.toThrow('TXT');
    expect(http.post).not.toHaveBeenCalled();
    http.post.mockReturnValue(of({ success: false, error: { message: 'Version changed' } }));
    await expect(firstValueFrom(service.process('d1', 'v4'))).rejects.toThrow('Version changed');
    expect(http.post).toHaveBeenCalledWith('/api/v1/knowledge/documents/d1/process', { documentVersionId: 'v4' });
  });

  it('updates and archives sources using the existing source contract', async () => {
    const { http, service } = fixture();
    http.patch.mockReturnValue(of({ success: true, data: { id: 'source/1' } }));
    await firstValueFrom(service.updateSource('source/1', { name: 'Updated', description: null }));
    expect(http.patch).toHaveBeenCalledWith('/api/v1/knowledge/sources/source%2F1', { name: 'Updated', description: null });
    http.post.mockReturnValue(of({ success: true, data: { id: 'source/1' } }));
    await firstValueFrom(service.archiveSource('source/1'));
    expect(http.post).toHaveBeenCalledWith('/api/v1/knowledge/sources/source%2F1/archive', {});
  });
});
