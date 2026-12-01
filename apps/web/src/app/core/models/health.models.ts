export type DependencyStatus = 'ok' | 'unavailable' | 'not_configured';

export interface DependencyHealth {
  status: DependencyStatus;
  message?: string;
}

export interface ReadinessDTO {
  status: 'ready' | 'not_ready';
  dependencies: {
    postgres: DependencyHealth;
    redis: DependencyHealth;
    aiEngine: DependencyHealth;
  };
}

export interface HealthResponse {
  success: boolean;
  data: ReadinessDTO;
  requestId?: string;
}
