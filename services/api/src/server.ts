import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { relative } from 'node:path';

import { createApp } from './app.js';
import { loadEnv, type ApiConfig } from './config/env.js';
import { closeDatabase, initializeDatabase } from './database/index.js';
import { createLogger, type Logger } from './logging/logger.js';
import { RedisService } from './services/redis.service.js';

export interface RunningServer {
  httpServer: Server;
  redis: RedisService;
  shutdown: (signal: string) => Promise<void>;
}

export async function startServer(config: ApiConfig = loadEnv()): Promise<RunningServer> {
  const logger = createLogger(config);
  const redis = new RedisService(config);
  const app = createApp(config, { redis });
  let httpServer: Server | null = null;
  let shuttingDown = false;

  await initializeDatabase(config.backend.nodeEnv);

  try {
    await redis.connect();
    logger.info(config.backend.redisEnabled ? 'Redis connection established' : 'Redis is disabled');
  } catch (error) {
    if (config.backend.redisRequired) {
      await closeDatabase();
      throw error;
    }
    logger.warn('Redis is unavailable; continuing because it is optional');
  }

  httpServer = createServer(app);
  await new Promise<void>((resolve, reject) => {
    httpServer?.once('error', reject);
    httpServer?.listen(config.backend.port, config.backend.host, () => resolve());
  });

  logger.info('API server listening', {
    host: config.backend.host,
    port: config.backend.port
  });

  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Shutdown requested', { signal });

    const timeout = setTimeout(() => {
      logger.error('Shutdown timed out', { signal });
      process.exitCode = 1;
    }, config.backend.shutdownTimeoutMs);
    timeout.unref();

    await new Promise<void>((resolve) => {
      if (!httpServer) {
        resolve();
        return;
      }
      let settled = false;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        resolve();
      };
      httpServer.close(finish);
      setTimeout(() => {
        if (settled) return;
        httpServer?.closeAllConnections();
        finish();
      }, config.backend.shutdownTimeoutMs).unref();
    });
    await redis.disconnect();
    await closeDatabase();
    clearTimeout(timeout);
    logger.info('Shutdown complete', { signal });
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  return { httpServer, redis, shutdown };
}

const isMainModule = process.argv[1] !== undefined
  && relative(fileURLToPath(import.meta.url), process.argv[1]) === '';

if (isMainModule) {
  startServer().catch((error: unknown) => {
    const logger: Logger = createLogger(loadEnv());
    logger.error('API startup failed', {
      error: error instanceof Error ? error.message : 'Unknown startup error'
    });
    process.exitCode = 1;
  });
}
