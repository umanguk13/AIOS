import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { AppConfigService } from '../config/app-config.service';
import { ApiResponse } from '../models/api.models';
import {
  CreateMemoryRequest,
  MemoryDTO,
  MemoryListOptions,
  MemoryOverviewDTO,
  MemoryPageDTO,
  UpdateMemoryRequest
} from '../models/memory.models';

@Injectable({ providedIn: 'root' })
export class MemoryApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly baseUrl = `${this.config.apiBaseUrl}/v1/memories`;

  list(options: MemoryListOptions = {}): Observable<ApiResponse<MemoryPageDTO>> {
    return this.http.get<ApiResponse<MemoryPageDTO>>(this.baseUrl, { params: toParams(options) });
  }

  overview(): Observable<ApiResponse<MemoryOverviewDTO>> {
    return this.http.get<ApiResponse<MemoryOverviewDTO>>(`${this.baseUrl}/overview`);
  }

  get(memoryId: string): Observable<ApiResponse<MemoryDTO>> {
    return this.http.get<ApiResponse<MemoryDTO>>(this.memoryUrl(memoryId));
  }

  create(request: CreateMemoryRequest): Observable<ApiResponse<MemoryDTO>> {
    return this.http.post<ApiResponse<MemoryDTO>>(this.baseUrl, request);
  }

  update(memoryId: string, request: UpdateMemoryRequest): Observable<ApiResponse<MemoryDTO>> {
    return this.http.patch<ApiResponse<MemoryDTO>>(this.memoryUrl(memoryId), request);
  }

  archive(memoryId: string): Observable<ApiResponse<MemoryDTO>> {
    return this.http.post<ApiResponse<MemoryDTO>>(`${this.memoryUrl(memoryId)}/archive`, {});
  }

  restore(memoryId: string): Observable<ApiResponse<MemoryDTO>> {
    return this.http.post<ApiResponse<MemoryDTO>>(`${this.memoryUrl(memoryId)}/restore`, {});
  }

  private memoryUrl(memoryId: string): string {
    return `${this.baseUrl}/${encodeURIComponent(memoryId)}`;
  }
}

function toParams(options: MemoryListOptions): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined) params = params.set(key, String(value));
  }
  return params;
}
