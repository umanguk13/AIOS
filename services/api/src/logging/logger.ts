import type { ApiConfig } from '../config/env.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogFields {
  requestId?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  durationMs?: number;
  error?: string;
  [key: string]: unknown;
}

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

const levels: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export function createLogger(config: ApiConfig): Logger {
  const threshold = levels[(config.backend.logLevel as LogLevel) in levels
    ? config.backend.logLevel as LogLevel
    : 'info'];

  const write = (level: LogLevel, message: string, fields: LogFields = {}): void => {
    if (levels[level] < threshold) return;
    const record = {
      timestamp: new Date().toISOString(),
      level,
      service: 'api',
      environment: config.backend.nodeEnv,
      message,
      ...fields
    };
    console[level === 'debug' ? 'log' : level](JSON.stringify(record));
  };

  return {
    debug: (message, fields) => write('debug', message, fields),
    info: (message, fields) => write('info', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    error: (message, fields) => write('error', message, fields)
  };
}
