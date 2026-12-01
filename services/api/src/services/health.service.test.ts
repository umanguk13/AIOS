import test from 'node:test';
import assert from 'node:assert/strict';

import { loadEnv } from '../config/env.js';
import { HealthService } from './health.service.js';
import { RedisService } from './redis.service.js';

test('health service treats disabled Redis as not configured', async () => {
  process.env.NODE_ENV = 'test';
  process.env.REDIS_ENABLED = 'false';
  process.env.REDIS_REQUIRED = 'false';

  const config = loadEnv();
  const redis = new RedisService(config);
  const health = new HealthService(config, redis);

  assert.deepEqual(await health.checkRedis(), { status: 'not_configured' });
});
