import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { ApiResponse } from '../models/api.models';

export interface ManualTask {
  id: string; title: string; description: string | null; status: 'pending' | 'completed' | 'cancelled'; createdAt: string; updatedAt: string;
}
export type TerminalStatus = Exclude<ManualTask['status'], 'pending'>;
@Injectable({providedIn: 'root'})
export class TaskApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/v1/tasks`;
  list(cursor?: string) {
    return this.http.get<ApiResponse<{items: ManualTask[]; nextCursor: string | null}>>(this.base,
      {params: cursor ? {limit:'25',cursor} : {limit:'25'}}).pipe(map(unwrap));
  }
  create(title: string, description: string) {
    return this.http.post<ApiResponse<ManualTask>>(this.base,{title,description}).pipe(map(unwrap));
  }
  finish(id: string, status: TerminalStatus) {
    return this.http.patch<ApiResponse<ManualTask>>(`${this.base}/${encodeURIComponent(id)}`,{status}).pipe(map(unwrap));
  }
}
function unwrap<T>(value: ApiResponse<T>): T {
  if (!value.success || value.data == null) throw new Error(value.error?.message ?? 'Incomplete task response.');
  return value.data;
}
