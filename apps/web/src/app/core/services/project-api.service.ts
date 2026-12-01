import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { AppConfigService } from '../config/app-config.service';
import { ApiResponse } from '../models/api.models';
import {
  CreateProjectRequest,
  ProjectDTO,
  ProjectListOptions,
  UpdateProjectRequest
} from '../models/project.models';

@Injectable({ providedIn: 'root' })
export class ProjectApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly baseUrl = `${this.config.apiBaseUrl}/v1/projects`;

  list(options: ProjectListOptions = {}): Observable<ApiResponse<ProjectDTO[]>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(options)) {
      if (value !== undefined) params = params.set(key, String(value));
    }
    return this.http.get<ApiResponse<ProjectDTO[]>>(this.baseUrl, { params });
  }

  get(projectId: string): Observable<ApiResponse<ProjectDTO>> {
    return this.http.get<ApiResponse<ProjectDTO>>(this.projectUrl(projectId));
  }

  create(request: CreateProjectRequest): Observable<ApiResponse<ProjectDTO>> {
    return this.http.post<ApiResponse<ProjectDTO>>(this.baseUrl, request);
  }

  update(projectId: string, request: UpdateProjectRequest): Observable<ApiResponse<ProjectDTO>> {
    return this.http.patch<ApiResponse<ProjectDTO>>(this.projectUrl(projectId), request);
  }

  archive(projectId: string): Observable<ApiResponse<ProjectDTO>> {
    return this.http.post<ApiResponse<ProjectDTO>>(`${this.projectUrl(projectId)}/archive`, {});
  }

  restore(projectId: string): Observable<ApiResponse<ProjectDTO>> {
    return this.http.post<ApiResponse<ProjectDTO>>(`${this.projectUrl(projectId)}/restore`, {});
  }

  private projectUrl(projectId: string): string {
    return `${this.baseUrl}/${encodeURIComponent(projectId)}`;
  }
}
