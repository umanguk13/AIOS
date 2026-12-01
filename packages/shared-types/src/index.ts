export type RequestStatus = 'success' | 'error' | 'pending';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  requestId?: string;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  uptime: number;
  timestamp: string;
}

export interface InternalAiRequest {
  requestId: string;
  userId?: string;
  conversationId?: string;
  input: string;
  context?: Record<string, unknown>;
}

export interface InternalAiResponse {
  requestId: string;
  status: RequestStatus;
  output: string;
  metadata?: Record<string, unknown>;
}

export * from './task-understanding.js';
export * from './clarification.js';
