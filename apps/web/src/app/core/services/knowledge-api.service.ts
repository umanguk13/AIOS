import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { AppConfigService } from '../config/app-config.service';
import { ApiResponse } from '../models/api.models';

export type SourceScope = 'USER' | 'PROJECT' | 'CONVERSATION';
export type SourceInput = { name: string; description?: string | null } & (
  { scope: 'USER' } | { scope: 'PROJECT'; projectId: string } | { scope: 'CONVERSATION'; conversationId: string }
);
export interface StudioSource { id: string; name: string; description: string | null; scope: SourceScope; status: string }
export interface StudioDocument {
  id: string; sourceId: string; title: string; contentType: string; status: string;
  currentVersion: number; documentVersionId: string | null; updatedAt: string;
}
export interface StudioDocumentDetail extends StudioDocument {
  contentSizeBytes: number;
  uploadedAt: string;
  processedAt: string | null;
  chunkCount: number;
  extractedPreview: string | null;
  previewTruncated: boolean;
}
export interface DocumentMetadataFilters {
  title?: string;
  status?: string;
  contentType?: string;
}
export interface StudioPage<T> { items: T[]; nextCursor: string | null }
interface UploadReceipt { id: string; documentVersionId: string; version: number; status: string; idempotent: boolean }
interface ProcessingReceipt { documentId: string; status: 'PROCESSED'; chunkCount: number }

const mediaTypes: Record<string, string> = {
  '.txt': 'text/plain', '.md': 'text/markdown', '.json': 'application/json', '.csv': 'text/csv'
};

@Injectable({ providedIn: 'root' })
export class KnowledgeApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/v1/knowledge`;

  listSources(cursor: string | null = null) {
    return this.http.get<ApiResponse<StudioPage<StudioSource>>>(`${this.base}/sources`, { params: pageParams(cursor) }).pipe(map(data));
  }

  listDocuments(sourceId: string, cursor: string | null = null, filters: DocumentMetadataFilters = {}) {
    let params = pageParams(cursor).set('sourceId', sourceId);
    if (filters.title?.trim()) params = params.set('title', filters.title.trim());
    if (filters.status) params = params.set('status', filters.status);
    if (filters.contentType) params = params.set('contentType', filters.contentType);
    return this.http.get<ApiResponse<StudioPage<StudioDocument>>>(`${this.base}/documents`, { params }).pipe(map(data));
  }

  getDocument(documentId: string) {
    return this.http.get<ApiResponse<StudioDocumentDetail>>(`${this.base}/documents/${encodeURIComponent(documentId)}`).pipe(map(data));
  }

  createSource(input: SourceInput) {
    return this.http.post<ApiResponse<StudioSource>>(`${this.base}/sources`, input).pipe(map(data));
  }

  updateSource(sourceId: string, input: { name?: string; description?: string | null }) {
    return this.http.patch<ApiResponse<StudioSource>>(`${this.base}/sources/${encodeURIComponent(sourceId)}`, input).pipe(map(data));
  }

  archiveSource(sourceId: string) {
    return this.http.post<ApiResponse<StudioSource>>(`${this.base}/sources/${encodeURIComponent(sourceId)}/archive`, {}).pipe(map(data));
  }

  upload(sourceId: string, file: File, documentId?: string): Observable<UploadReceipt> {
    const contentType = mediaTypes[file.name.slice(file.name.lastIndexOf('.')).toLowerCase()];
    if (!contentType || !file.size) return throwError(() => new Error('Choose a nonempty TXT, Markdown, JSON, or CSV file.'));
    // The ingestion API transports the original filename in a request header.
    if (/[^\x20-\x7e]/.test(file.name)) return throwError(() => new Error('Rename the file using printable ASCII characters before uploading.'));
    let headers = new HttpHeaders({
      'Content-Type': contentType, 'X-Knowledge-Filename': file.name, 'X-Knowledge-Source-Id': sourceId
    });
    if (documentId) headers = headers.set('X-Knowledge-Document-Id', documentId);
    return this.http.post<ApiResponse<UploadReceipt>>(`${this.base}/documents`, file, { headers }).pipe(map(data));
  }

  process(documentId: string, documentVersionId: string) {
    return this.http.post<ApiResponse<ProcessingReceipt>>(`${this.base}/documents/${encodeURIComponent(documentId)}/process`, {
      documentVersionId
    }).pipe(map(data));
  }
}

function data<T>(envelope: ApiResponse<T>): T {
  if (!envelope.success || envelope.data == null) throw new Error(envelope.error?.message ?? 'The knowledge API returned an incomplete response.');
  return envelope.data;
}

function pageParams(cursor: string | null): HttpParams {
  const params = new HttpParams().set('limit', 25);
  return cursor ? params.set('cursor', cursor) : params;
}
