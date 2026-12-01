import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { AppConfigService } from '../config/app-config.service';
import { ApiResponse, HealthData } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class ApiClientService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);

  getHealth(): Observable<ApiResponse<HealthData>> {
    return this.http.get<ApiResponse<HealthData>>(`${this.config.apiBaseUrl}/health`);
  }
}
