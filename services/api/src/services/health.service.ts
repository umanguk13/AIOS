import { checkDatabaseHealth, type DatabaseHealthResult } from '../database/index.js';
import type { ApiConfig } from '../config/env.js';
import { RedisService } from './redis.service.js';
import type { AIEngineClient } from './ai-engine/ai-engine.client.js';

export interface DependencyHealth {
  status: 'ok' | 'unavailable' | 'not_configured';
  message?: string;
}

export interface ReadinessResult {
  ready: boolean;
  dependencies: {
    postgres: DependencyHealth;
    redis: DependencyHealth;
    aiEngine: DependencyHealth;
  };
}

export class HealthService {
  constructor(
    private readonly config: ApiConfig,
    private readonly redis: RedisService,
    private readonly aiClient?: AIEngineClient
  ) {}

  async checkDatabase(): Promise<DatabaseHealthResult> {
    return checkDatabaseHealth();
  }

  async checkRedis(): Promise<DependencyHealth> {
    if (!this.config.backend.redisEnabled) return { status: 'not_configured' };

    try {
      await this.redis.ping();
      return { status: 'ok' };
    } catch {
      return { status: 'unavailable' };
    }
  }

  async checkReadiness(): Promise<ReadinessResult> {
    const database = await this.checkDatabase();
    const redis = await this.checkRedis();
    const aiEngine = await this.checkAIEngine();
    const postgres: DependencyHealth = database.status === 'healthy'
      ? { status: 'ok' }
      : { status: 'unavailable' };

    return {
      ready: postgres.status === 'ok' && (!this.config.backend.redisRequired || redis.status === 'ok'),
      dependencies: { postgres, redis, aiEngine }
    };
  }

  private async checkAIEngine(): Promise<DependencyHealth> {
    if (!this.config.backend.aiEngineEnabled || !this.aiClient) return { status: 'not_configured' };
    const ready = await this.aiClient.checkReadiness('health-check');
    return ready ? { status: 'ok' } : { status: 'unavailable' };
  }
}
