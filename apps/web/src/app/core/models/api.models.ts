export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
  requestId?: string;
}

export interface HealthData {
  status: string;
  service?: string;
  dependencies?: Record<string, string>;
}

export interface PlaceholderItem {
  id: string;
  title: string;
  description: string;
  meta: string;
}
